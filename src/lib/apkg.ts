import { Collection, Deck, DeckConfig, Note, Notetype, Package } from "ankipack";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";

import {
  extractReferencedMediaFilenames,
  loadMediaBytes,
  replaceMediaTokensForAnki,
} from "lib/media-storage";
import {
  isBuiltinNoteType,
  type CustomNoteType,
  type MediaAsset,
  type StudyCard,
} from "lib/schemas";
import { hasTypst, renderTypstTokensToSvg } from "lib/typst";

let sqlPromise: null | Promise<SqlJsStatic> = null;

export function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
  }
  return sqlPromise;
}

export async function openAnkiCollection(bytes: Uint8Array): Promise<Collection> {
  const SQL = await getSql();
  return Collection.open(bytes, SQL);
}

const DEFAULT_CARD_CSS = `
.card {
  font-family: "Plus Jakarta Sans", Arial, sans-serif;
  font-size: 18px;
  line-height: 1.55;
  text-align: left;
  color: #1c1917;
  background-color: #fafaf9;
  padding: 20px;
}
code {
  font-family: "JetBrains Mono", monospace;
  font-size: 0.9em;
  background: #f5f5f4;
  padding: 2px 5px;
  border-radius: 4px;
}
`.trim();

function slugifyFilename(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "anki-package";
}

const ALLOWED_INLINE_STYLE_PROPS = new Set([
  "color",
  "background-color",
  "font-weight",
  "font-style",
  "text-decoration",
]);

function filterSafeInlineStyles(rawStyle: string): string {
  return rawStyle
    .split(";")
    .map((decl) => decl.trim())
    .filter((decl) => {
      const colonIdx = decl.indexOf(":");
      if (colonIdx <= 0) return false;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      return ALLOWED_INLINE_STYLE_PROPS.has(prop);
    })
    .join("; ");
}

function unwrapElement(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  el.remove();
}

/**
 * Cleans Lexical HTML so exported Anki cards look hand-written:
 * - NO `<p>` or wrapper `<div>` tags (converted to `<br>` line breaks)
 * - NO `<span style="white-space: pre-wrap;">` or bare wrapper `<span>`s
 * - NO `class="..."` or margin/padding pollution
 * - Keeps semantic tags (`<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<s>`, `<code>`, `<sub>`, `<sup>`, `<ul>`, `<ol>`, `<li>`, `<br>`, `<img>`, `<video>`)
 *   and `<span style="color:...; background-color:...">`
 */
function cleanHtmlForAnki(html: string): string {
  if (typeof DOMParser === "undefined") {
    return html
      .replace(/<\/?p[^>]*>/gi, "<br>")
      .replace(/\sclass="[^"]*"/g, "")
      .replace(/\sstyle="white-space:\s*pre-wrap;?"/gi, "");
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  // Remove any stray script/style tags before processing
  for (const bad of Array.from(doc.body.querySelectorAll("script, style"))) {
    bad.remove();
  }

  // Convert Tailwind formatting classes to minimal semantic tags / styles before stripping `class`
  for (const el of Array.from(doc.body.querySelectorAll("[class]"))) {
    const classes = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
    const existing = el.getAttribute("style") ?? "";
    const extras: string[] = [];

    for (const cls of classes) {
      if (cls === "font-semibold" || cls === "font-bold") extras.push("font-weight: 600");
      else if (cls === "italic") extras.push("font-style: italic");
      else if (cls === "underline") extras.push("text-decoration: underline");
      else if (cls === "line-through") extras.push("text-decoration: line-through");
    }

    el.removeAttribute("class");
    const combined = filterSafeInlineStyles([existing, ...extras].filter(Boolean).join("; "));
    if (combined) {
      el.setAttribute("style", combined);
    } else {
      el.removeAttribute("style");
    }
  }

  // Strip disallowed styles (e.g. white-space: pre-wrap, margin, etc.) from non-media elements
  for (const el of Array.from(doc.body.querySelectorAll("[style]"))) {
    const tag = el.tagName.toLowerCase();
    if (tag === "img" || tag === "video") continue;
    const safe = filterSafeInlineStyles(el.getAttribute("style") ?? "");
    if (safe) {
      el.setAttribute("style", safe);
    } else {
      el.removeAttribute("style");
    }
  }

  // Convert <p> and <div> blocks to plain content separated by <br>
  const blocks = Array.from(doc.body.querySelectorAll("p, div"));
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!block || !block.parentNode) continue;

    // Drop completely empty/whitespace-only paragraphs
    const hasMedia = block.querySelector("img, video, br") !== null;
    const text = (block.textContent ?? "").replace(/\u00a0/g, " ").trim();
    if (!hasMedia && !text) {
      block.remove();
      continue;
    }

    // Insert <br> before this block if there is already meaningful content before it
    if (block.previousSibling) {
      block.parentNode.insertBefore(doc.createElement("br"), block);
    }
    unwrapElement(block);
  }

  // Unwrap bare <span> tags that carry no style or attributes
  for (const span of Array.from(doc.body.querySelectorAll("span")).reverse()) {
    const hasStyle = Boolean(span.getAttribute("style")?.trim());
    if (!hasStyle) {
      unwrapElement(span);
    }
  }

  return doc.body.innerHTML
    .replace(/\u00a0/g, " ")
    .replace(/^(?:\s*<br\s*\/?>\s*)+/i, "")
    .replace(/(?:\s*<br\s*\/?>\s*)+$/i, "")
    .replace(/(?:<br\s*\/?>\s*){3,}/gi, "<br><br>")
    .replace(/>\s+<br/g, "><br")
    .trim();
}

function normalizeForAnki(content: string): string {
  const withBreaks =
    content.includes("<p") || content.includes("<div") || content.includes("<br")
      ? content
      : content.replace(/\n/g, "<br>");
  return cleanHtmlForAnki(withBreaks);
}

/**
 * Formats generated Anki HTML with clean blank lines between `<br>`, `<svg>`,
 * cloze-wrapped SVGs, `<img>`, and `<video>` blocks so the Source Code tab in Anki
 * is easy to read and debug without adding extra visual spacing.
 */
function formatAnkiHtml(html: string): string {
  return html
    .replace(/(<br\s*\/?>)/gi, "$1\n\n")
    .replace(/(\{\{c\d+::<svg[\s\S]*?<\/svg>\}\})/gi, "\n\n$1\n\n")
    .replace(/(?<!::)(<svg[\s\S]*?<\/svg>)/gi, "\n\n$1\n\n")
    .replace(/(<(?:img|video)\b[^>]*>(?:<\/video>)?)/gi, "\n\n$1\n\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function normalizeForAnkiAsync(
  content: string,
  enableTypst: boolean,
  typstHeader: string | undefined,
  mediaList: MediaAsset[],
  referencedOut: Set<string>,
): Promise<string> {
  const cleaned = normalizeForAnki(content);
  for (const name of extractReferencedMediaFilenames(cleaned)) {
    referencedOut.add(name);
  }
  const withMedia = replaceMediaTokensForAnki(cleaned, mediaList);
  const withTypst =
    enableTypst && hasTypst(withMedia)
      ? await renderTypstTokensToSvg(withMedia, {
          clozeMode: "plain",
          forAnki: true,
          typstHeader,
        })
      : withMedia;
  return formatAnkiHtml(withTypst);
}

function computeStableNotetypeId(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep ID in a positive safe 13-digit integer range matching Anki notetype IDs
  return 1_600_000_000_000 + (hash >>> 0);
}

function resolveAnkiNotetypeId(def: CustomNoteType): number {
  if (def.ankiId) {
    const parsed = Number(def.ankiId);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return computeStableNotetypeId(`${def.id}:${def.name}`);
}

export async function exportCardsToApkg(
  cards: StudyCard[],
  packageName: string,
  customNoteTypes: CustomNoteType[] = [],
  options?: {
    enableTypst?: boolean;
    media?: MediaAsset[];
    typstHeader?: string;
  },
): Promise<void> {
  if (cards.length === 0) {
    throw new Error("Adicione ao menos um card antes de exportar o pacote .apkg.");
  }

  const hasBuiltinCard = cards.some((card) => isBuiltinNoteType(card.noteType));

  if (hasBuiltinCard && customNoteTypes.length === 0) {
    throw new Error(
      "Envie primeiro um arquivo .colpkg ou .apkg com seus tipos de cards para exportar.",
    );
  }

  const enableTypst = options?.enableTypst ?? false;
  const typstHeader = options?.typstHeader;
  const mediaList = options?.media ?? [];
  const referencedFilenames = new Set<string>();

  const SQL = await getSql();
  const pkg = new Package();
  const customTypeInstances = new Map<string, Notetype>();

  const getNotetypeInstance = (def: CustomNoteType): Notetype => {
    const existing = customTypeInstances.get(def.id);
    if (existing) return existing;

    const instance = new Notetype({
      css: def.css || DEFAULT_CARD_CSS,
      fields: def.fields.map((name) => ({ name })),
      id: resolveAnkiNotetypeId(def),
      name: def.name,
      templates: def.templates.map((tpl) => ({
        name: tpl.name,
        questionFormat: tpl.questionFormat,
        answerFormat: tpl.answerFormat,
      })),
      type: def.kind,
    });
    customTypeInstances.set(def.id, instance);
    return instance;
  };

  // Match builtin cards to imported Anki note types first, or any existing user note type
  const findMatchingSyncedType = (builtin: string): CustomNoteType | undefined => {
    if (builtin === "cloze") {
      return (
        customNoteTypes.find((nt) => nt.ankiId && nt.kind === "cloze") ??
        customNoteTypes.find((nt) => nt.kind === "cloze") ??
        customNoteTypes[0]
      );
    }
    if (builtin === "basic_reversed") {
      return (
        customNoteTypes.find(
          (nt) => nt.ankiId && nt.kind === "normal" && nt.templates.length >= 2,
        ) ??
        customNoteTypes.find((nt) => nt.ankiId && nt.kind === "normal") ??
        customNoteTypes.find((nt) => nt.kind === "normal") ??
        customNoteTypes[0]
      );
    }
    return (
      customNoteTypes.find(
        (nt) => nt.ankiId && nt.kind === "normal" && nt.templates.length === 1,
      ) ??
      customNoteTypes.find((nt) => nt.ankiId && nt.kind === "normal") ??
      customNoteTypes.find((nt) => nt.kind === "normal") ??
      customNoteTypes[0]
    );
  };

  const decksMap = new Map<string, Deck>();

  for (const card of cards) {
    const deckName = card.deck.trim() || "Geral";
    let deck = decksMap.get(deckName);

    if (!deck) {
      deck = new Deck({
        config: new DeckConfig({
          name: `${deckName} Config`,
          desiredRetention: 0.9,
        }),
        description: `Gerado por Anki Package Creator (${packageName})`,
        name: deckName,
      });
      decksMap.set(deckName, deck);
      pkg.addDeck(deck);
    }

    let resolvedDef: CustomNoteType | undefined;
    if (isBuiltinNoteType(card.noteType)) {
      resolvedDef = findMatchingSyncedType(card.noteType);
    } else {
      resolvedDef = customNoteTypes.find((nt) => nt.id === card.noteType);
    }

    if (!resolvedDef) {
      throw new Error(
        `O card "${card.id.slice(0, 8)}" usa um tipo de nota não sincronizado. Importe seu .apkg/.colpkg em "Tipos" e selecione o tipo correspondente.`,
      );
    }

    const notetype = getNotetypeInstance(resolvedDef);
    const fields = await Promise.all(
      resolvedDef.fields.map((fieldName, idx) => {
        const raw =
          card.fieldValues?.[fieldName] ?? (idx === 0 ? card.front : idx === 1 ? card.back : "");
        return normalizeForAnkiAsync(raw, enableTypst, typstHeader, mediaList, referencedFilenames);
      }),
    );

    const note = new Note({
      fields,
      guid: card.id,
      notetype,
      tags: card.tags,
    });

    deck.addNote(note);
  }

  // Attach referenced media files from IndexedDB into the .apkg archive
  const mediaByFilename = new Map<string, MediaAsset>();
  for (const asset of mediaList) {
    mediaByFilename.set(asset.filename, asset);
  }
  for (const filename of referencedFilenames) {
    const asset = mediaByFilename.get(filename);
    if (!asset) continue;
    const bytes = await loadMediaBytes(asset.id);
    if (bytes) {
      pkg.addMedia(asset.filename, bytes);
    }
  }

  const bytes = await pkg.toUint8Array(SQL);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/octet-stream",
  });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${slugifyFilename(packageName)}.apkg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
