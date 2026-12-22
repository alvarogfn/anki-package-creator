import { Collection, Deck, DeckConfig, Note, Notetype, Package } from "ankipack";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import {
  extractReferencedMediaFilenames,
  loadMediaBytes,
  replaceMediaTokensForAnki,
} from "./mediaStorage";
import { isBuiltinNoteType, type CustomNoteType, type MediaAsset, type StudyCard } from "./schemas";
import { hasTypst, renderTypstTokensToSvg } from "./typst";

let sqlPromise: Promise<SqlJsStatic> | null = null;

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

const CLASS_TO_INLINE_STYLE: Record<string, string> = {
  "font-semibold": "font-weight: 600",
  "font-bold": "font-weight: 700",
  italic: "font-style: italic",
  underline: "text-decoration: underline",
  "line-through": "text-decoration: line-through",
  "font-mono": 'font-family: "JetBrains Mono", ui-monospace, monospace',
  rounded: "border-radius: 4px",
  "bg-stone-100": "background-color: #f5f5f4",
  "px-1": "padding-left: 4px; padding-right: 4px",
  "py-0.5": "padding-top: 2px; padding-bottom: 2px",
  "text-[0.9em]": "font-size: 0.9em",
  "text-stone-800": "color: #292524",
  "text-stone-500": "color: #78716c",
  "text-sm": "font-size: 0.875em",
  "m-0": "margin: 0",
  "mb-1.5": "margin-bottom: 0.45em",
  "mt-3": "margin-top: 0.75em",
};

function convertClassesToInlineStyles(html: string): string {
  if (typeof DOMParser === "undefined") {
    return html.replace(/\sclass="[^"]*"/g, "");
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  for (const el of Array.from(doc.body.querySelectorAll("[class]"))) {
    const classes = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
    const extraStyles: string[] = [];

    for (const cls of classes) {
      const mapped = CLASS_TO_INLINE_STYLE[cls];
      if (mapped) {
        extraStyles.push(mapped);
      }
    }

    el.removeAttribute("class");

    const existingStyle = (el.getAttribute("style") ?? "").trim().replace(/;+$/, "");
    const combined = [existingStyle, ...extraStyles].filter(Boolean).join("; ");
    if (combined) {
      el.setAttribute("style", `${combined};`);
    }
  }

  // Ensure semantic formatting tags carry crisp inline defaults inside Anki
  for (const codeEl of Array.from(doc.body.querySelectorAll("code"))) {
    const existing = (codeEl.getAttribute("style") ?? "").trim().replace(/;+$/, "");
    if (!existing) {
      codeEl.setAttribute(
        "style",
        'font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 0.9em; background-color: #f5f5f4; color: #292524; padding: 2px 5px; border-radius: 4px;',
      );
    }
  }

  return doc.body.innerHTML;
}

function normalizeForAnki(content: string): string {
  const withBreaks =
    content.includes("<p") || content.includes("<div") || content.includes("<br")
      ? content
      : content.replace(/\n/g, "<br>");
  return convertClassesToInlineStyles(withBreaks);
}

async function normalizeForAnkiAsync(
  content: string,
  enableTypst: boolean,
  typstHeader: string | undefined,
  mediaList: MediaAsset[],
  referencedOut: Set<string>,
): Promise<string> {
  const inlineStyled = normalizeForAnki(content);
  for (const name of extractReferencedMediaFilenames(inlineStyled)) {
    referencedOut.add(name);
  }
  const withMedia = replaceMediaTokensForAnki(inlineStyled, mediaList);
  if (enableTypst && hasTypst(withMedia)) {
    return renderTypstTokensToSvg(withMedia, { typstHeader });
  }
  return withMedia;
}

export async function exportCardsToApkg(
  cards: StudyCard[],
  packageName: string,
  customNoteTypes: CustomNoteType[] = [],
  options?: {
    enableTypst?: boolean;
    typstHeader?: string;
    media?: MediaAsset[];
  },
): Promise<void> {
  if (cards.length === 0) {
    throw new Error("Adicione ao menos um card antes de exportar o pacote .apkg.");
  }

  const enableTypst = options?.enableTypst ?? false;
  const typstHeader = options?.typstHeader;
  const mediaList = options?.media ?? [];
  const referencedFilenames = new Set<string>();

  const SQL = await getSql();
  const pkg = new Package();

  const basicType = Notetype.basic({ name: "APC Básico", css: DEFAULT_CARD_CSS });
  const reversedType = Notetype.basicAndReversed({
    name: "APC Básico + Invertido",
    css: DEFAULT_CARD_CSS,
  });
  const clozeType = Notetype.cloze({ name: "APC Cloze", css: DEFAULT_CARD_CSS });
  const customTypeInstances = new Map<string, Notetype>();

  const getCustomNotetypeInstance = (def: CustomNoteType): Notetype => {
    const existing = customTypeInstances.get(def.id);
    if (existing) return existing;

    const instance = new Notetype({
      name: def.name,
      type: def.kind,
      css: def.css || DEFAULT_CARD_CSS,
      fields: def.fields.map((name) => ({ name })),
      templates: def.templates.map((tpl) => ({
        name: tpl.name,
        questionFormat: tpl.questionFormat,
        answerFormat: tpl.answerFormat,
      })),
    });
    customTypeInstances.set(def.id, instance);
    return instance;
  };

  const decksMap = new Map<string, Deck>();

  for (const card of cards) {
    const deckName = card.deck.trim() || "Geral";
    let deck = decksMap.get(deckName);

    if (!deck) {
      deck = new Deck({
        name: deckName,
        description: `Gerado por Anki Package Creator (${packageName})`,
        config: new DeckConfig({
          name: `${deckName} Config`,
          desiredRetention: 0.9,
        }),
      });
      decksMap.set(deckName, deck);
      pkg.addDeck(deck);
    }

    let notetype: Notetype;
    let fields: string[];

    if (isBuiltinNoteType(card.noteType)) {
      notetype =
        card.noteType === "cloze"
          ? clozeType
          : card.noteType === "basic_reversed"
            ? reversedType
            : basicType;
      fields = await Promise.all([
        normalizeForAnkiAsync(card.front, enableTypst, typstHeader, mediaList, referencedFilenames),
        normalizeForAnkiAsync(card.back, enableTypst, typstHeader, mediaList, referencedFilenames),
      ]);
    } else {
      const customDef = customNoteTypes.find((nt) => nt.id === card.noteType);
      if (customDef) {
        notetype = getCustomNotetypeInstance(customDef);
        fields = await Promise.all(
          customDef.fields.map((fieldName, idx) => {
            const raw =
              card.fieldValues?.[fieldName] ??
              (idx === 0 ? card.front : idx === 1 ? card.back : "");
            return normalizeForAnkiAsync(
              raw,
              enableTypst,
              typstHeader,
              mediaList,
              referencedFilenames,
            );
          }),
        );
      } else {
        notetype = basicType;
        fields = await Promise.all([
          normalizeForAnkiAsync(
            card.front,
            enableTypst,
            typstHeader,
            mediaList,
            referencedFilenames,
          ),
          normalizeForAnkiAsync(
            card.back,
            enableTypst,
            typstHeader,
            mediaList,
            referencedFilenames,
          ),
        ]);
      }
    }

    const note = new Note({
      notetype,
      fields,
      tags: card.tags,
      guid: card.id,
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
