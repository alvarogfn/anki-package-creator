import { $typst } from "@myriaddreamin/typst.ts";

import { DEFAULT_TYPST_HEADER } from "lib/schemas";

const COMPILER_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-web-compiler@0.7.0/pkg/typst_ts_web_compiler_bg.wasm";
const RENDERER_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-renderer@0.7.0/pkg/typst_ts_renderer_bg.wasm";

const CLOZE_REGEX = /\{\{c(\d+)::([\s\S]+?)(?:::([\s\S]*?))?\}\}/g;

let initialized = false;
const svgCache = new Map<string, string>();

function ensureTypstInitialized() {
  if (initialized) return;
  $typst.setCompilerInitOptions({
    getModule: () => COMPILER_WASM_URL,
  });
  $typst.setRendererInitOptions({
    getModule: () => RENDERER_WASM_URL,
  });
  initialized = true;
}

/**
 * Matches Typst notation across plain text OR Lexical HTML paragraphs:
 * - Document block: `$$ ... $$` (including `<p>$$</p>...<p>$$</p>`)
 * - Math block: `$ math $` (whitespace/newlines/paragraphs inside single `$`)
 * - Inline math: `$math$` (compact single `$` without surrounding spaces)
 */
const TYPST_BLOCK_HTML_REGEX =
  /(?:<p\b[^>]*>\s*\$\$\s*<\/p>([\s\S]+?)<p\b[^>]*>\s*\$\$\s*<\/p>|\$\$([\s\S]+?)\$\$|<p\b[^>]*>\s*\$\s*<\/p>([\s\S]+?)<p\b[^>]*>\s*\$\s*<\/p>|\$(?!\$)([^$]+?)(?<!\$)\$)/gi;

export type TypstMode = "block-math" | "doc" | "inline-math";
export type TypstClozeMode = "answer" | "plain" | "question";

export function hasTypst(content: string): boolean {
  TYPST_BLOCK_HTML_REGEX.lastIndex = 0;
  return TYPST_BLOCK_HTML_REGEX.test(content);
}

/**
 * Converts Lexical HTML fragments inside a Typst block back to clean plain Typst source code.
 */
function htmlToTypstSource(raw: string): string {
  const withNewlines = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p\b[^>]*>/gi, "\n")
    .replace(/<\/div>\s*<div\b[^>]*>/gi, "\n")
    .replace(/<\/?(?:p|div|span|b|strong|i|em|u|s|code|pre)\b[^>]*>/gi, "");

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(`<pre>${withNewlines}</pre>`, "text/html");
    return (doc.body.textContent ?? withNewlines).replace(/\u00a0/g, " ").trim();
  }

  return withNewlines
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\u00a0/g, " ")
    .trim();
}

function escapeTypstString(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function processClozeInTypst(
  code: string,
  mode: TypstMode,
  clozeMode: TypstClozeMode,
): { clozeIndex: string | null; code: string } {
  CLOZE_REGEX.lastIndex = 0;
  let firstClozeIndex: null | string = null;

  const processed = code.replace(
    CLOZE_REGEX,
    (_match, index: string, content: string, hint?: string) => {
      if (!firstClozeIndex) firstClozeIndex = index;

      if (clozeMode === "plain") {
        // When compiling for Anki export, render the full answer cleanly
        return content;
      }

      if (clozeMode === "question") {
        const label = hint?.trim() ? hint.trim() : "...";
        if (mode === "doc") {
          return `#text(fill: rgb("#d97706"))[[${label}]]`;
        }
        return `#text(fill: rgb("#d97706"), "[${escapeTypstString(label)}]")`;
      }

      // Answer mode
      if (mode === "doc") {
        return `#text(fill: rgb("#059669"))[${content}]`;
      }
      return `#text(fill: rgb("#059669"))[$${content}$]`;
    },
  );

  return { clozeIndex: firstClozeIndex, code: processed };
}

function buildTypstSource(rawCode: string, mode: TypstMode, typstHeader: string): string {
  const header = typstHeader.trim() || DEFAULT_TYPST_HEADER;
  const code = htmlToTypstSource(rawCode);

  if (mode === "doc") {
    return `${header}\n\n${code}`;
  }

  if (mode === "block-math") {
    return `${header}\n\n$ ${code} $`;
  }

  const body = code.startsWith("#") ? code : `$${code}$`;
  return `${header}\n\n${body}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isNeutralDarkColor(value: string): boolean {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "");
  if (normalized === "black" || normalized === "currentcolor") {
    return normalized === "black";
  }

  let r: number;
  let g: number;
  let b: number;

  if (/^#[0-9a-f]{3}$/.test(normalized)) {
    r = Number.parseInt(normalized[1] + normalized[1], 16);
    g = Number.parseInt(normalized[2] + normalized[2], 16);
    b = Number.parseInt(normalized[3] + normalized[3], 16);
  } else if (/^#[0-9a-f]{6}$/.test(normalized)) {
    r = Number.parseInt(normalized.slice(1, 3), 16);
    g = Number.parseInt(normalized.slice(3, 5), 16);
    b = Number.parseInt(normalized.slice(5, 7), 16);
  } else {
    const rgbMatch = /^rgba?\((\d+),(\d+),(\d+)/.exec(normalized);
    if (!rgbMatch) return false;
    r = Number.parseInt(rgbMatch[1] ?? "255", 10);
    g = Number.parseInt(rgbMatch[2] ?? "255", 10);
    b = Number.parseInt(rgbMatch[3] ?? "255", 10);
  }

  // Match black and near-black neutral charcoal colors (e.g. #000000, #1c1917)
  const maxChannel = Math.max(r, g, b);
  const spread = maxChannel - Math.min(r, g, b);
  return maxChannel <= 55 && spread <= 18;
}

/**
 * Strips typst.ts interactive JS viewer bloat (`<script>`, `<foreignObject>`, `<style>`,
 * `data-tid`, `h5:div` selection layers, empty hint groups) to produce a pure, standalone SVG
 * that adapts to light and dark mode via `currentColor` without any CSS classes.
 */
function stripTypstSvgBloat(svgMarkup: string): string {
  const trimmed = svgMarkup.trim();
  if (typeof DOMParser === "undefined") {
    return trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "");
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, "image/svg+xml");
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== "svg") {
    return trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "");
  }

  // Remove interactive scripts, selection overlays, and typst.ts CSS stylesheets
  for (const selector of ["script", "foreignObject", "style", ".typst-content-hint"]) {
    for (const el of Array.from(svgEl.querySelectorAll(selector))) {
      el.remove();
    }
  }

  // Remove empty <defs>
  for (const defs of Array.from(svgEl.querySelectorAll("defs"))) {
    if (!defs.children.length) defs.remove();
  }

  // Set currentColor on root <svg> so Anki WebView/WKWebView always inherits light/dark text color
  svgEl.setAttribute("fill", "currentColor");

  // Clean internal metadata/attributes and convert neutral dark colors to `currentColor`
  const attrsToStrip = ["data-tid", "data-width", "data-height", "xmlns:h5"];
  const allEls = [svgEl, ...Array.from(svgEl.querySelectorAll("*"))];
  for (const el of allEls) {
    for (const attr of attrsToStrip) {
      el.removeAttribute(attr);
    }
    const cls = el.getAttribute("class");
    if (cls && cls.startsWith("typst-")) {
      el.removeAttribute("class");
    }

    for (const colorAttr of ["fill", "stroke"] as const) {
      const val = el.getAttribute(colorAttr);
      if (val && isNeutralDarkColor(val)) {
        el.setAttribute(colorAttr, "currentColor");
      }
    }

    // Handle inline style fill/stroke if emitted by Typst
    const styleVal = el.getAttribute("style");
    if (styleVal) {
      const updatedStyle = styleVal.replace(
        /\b(fill|stroke)\s*:\s*([^;]+)/gi,
        (full, prop: string, rawVal: string) =>
          isNeutralDarkColor(rawVal) ? `${prop}: currentColor` : full,
      );
      if (updatedStyle !== styleVal) {
        el.setAttribute("style", updatedStyle);
      }
    }
  }

  // Ensure outline glyph paths don't keep unused class attribute
  for (const path of Array.from(svgEl.querySelectorAll("path.outline_glyph"))) {
    path.removeAttribute("class");
  }

  // Remove inline overflow:visible bloat if harmless, keep clean SVG dimensions
  svgEl.style.removeProperty("overflow");
  if (!svgEl.getAttribute("style")) {
    svgEl.removeAttribute("style");
  }

  return new XMLSerializer().serializeToString(svgEl).replace(/\s+xmlns:xlink="[^"]*"/g, "");
}

function normalizeInlineSvg(svgMarkup: string, display: boolean, forAnki: boolean): string {
  const pureSvg = stripTypstSvgBloat(svgMarkup);

  if (forAnki) {
    return pureSvg;
  }

  if (display) {
    return `<div class="typst-block" style="margin: 0.65em 0; text-align: center; overflow-x: auto;">${pureSvg}</div>`;
  }
  return `<span class="typst-inline" style="display: inline-block; vertical-align: middle; line-height: 0;">${pureSvg}</span>`;
}

export async function compileTypstToSvg(
  code: string,
  mode: TypstMode,
  typstHeader: string = DEFAULT_TYPST_HEADER,
  options?: { clozeMode?: TypstClozeMode; forAnki?: boolean },
): Promise<{ clozeIndex: string | null; svgHtml: string }> {
  const clozeMode = options?.clozeMode ?? "plain";
  const forAnki = options?.forAnki ?? false;
  const rawClean = htmlToTypstSource(code);
  const { clozeIndex, code: cleanCode } = processClozeInTypst(rawClean, mode, clozeMode);
  const headerKey = typstHeader.trim();
  const cacheKey = `${forAnki ? "anki" : "prev"}:${clozeMode}:${mode}:${headerKey.length}:${headerKey}:${cleanCode}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return { clozeIndex, svgHtml: cached };

  ensureTypstInitialized();
  const source = buildTypstSource(cleanCode, mode, headerKey);
  const svg = await $typst.svg({ mainContent: source });
  const wrapped = normalizeInlineSvg(svg, mode !== "inline-math", forAnki);
  svgCache.set(cacheKey, wrapped);
  return { clozeIndex, svgHtml: wrapped };
}

interface TypstMatch {
  code: string;
  end: number;
  fullMatch: string;
  mode: TypstMode;
  start: number;
}

function findTypstMatches(content: string): TypstMatch[] {
  const matches: TypstMatch[] = [];
  TYPST_BLOCK_HTML_REGEX.lastIndex = 0;

  let m: null | RegExpExecArray;
  while ((m = TYPST_BLOCK_HTML_REGEX.exec(content)) !== null) {
    const fullMatch = m[0];
    const htmlDocBlock = m[1];
    const doubleDollarInner = m[2];
    const htmlMathBlock = m[3];
    const singleDollarInner = m[4];

    let code = "";
    let mode: TypstMode = "inline-math";

    if (htmlDocBlock !== undefined) {
      code = htmlDocBlock;
      mode = "doc";
    } else if (doubleDollarInner !== undefined) {
      code = doubleDollarInner;
      mode = "doc";
    } else if (htmlMathBlock !== undefined) {
      code = htmlMathBlock;
      mode = "block-math";
    } else if (singleDollarInner !== undefined) {
      code = singleDollarInner;
      const containsHtmlBreaks = /<(?:br|\/p|p\b|\/div|div\b)/i.test(singleDollarInner);
      const isDisplayMath =
        containsHtmlBreaks ||
        singleDollarInner.includes("\n") ||
        (/^\s/.test(singleDollarInner) && /\s$/.test(singleDollarInner));
      mode = isDisplayMath ? "block-math" : "inline-math";
    }

    matches.push({
      code,
      end: m.index + fullMatch.length,
      fullMatch,
      mode,
      start: m.index,
    });
  }

  return matches;
}

/**
 * Replaces every Typst token in `content` with compiled pure SVG markup.
 * Handles `$math$` (inline), `$ math $` (display block), `$$ ... $$` (document),
 * and Anki `{{cN::...}}` cloze deletions.
 */
export async function renderTypstTokensToSvg(
  content: string,
  options?: { clozeMode?: TypstClozeMode; forAnki?: boolean; typstHeader?: string },
): Promise<string> {
  const matches = findTypstMatches(content);
  if (matches.length === 0) return content;

  const typstHeader = options?.typstHeader ?? DEFAULT_TYPST_HEADER;
  const clozeMode = options?.clozeMode ?? "plain";
  const forAnki = options?.forAnki ?? false;
  let result = "";
  let cursor = 0;

  for (const match of matches) {
    result += content.slice(cursor, match.start);
    try {
      const { clozeIndex, svgHtml } = await compileTypstToSvg(match.code, match.mode, typstHeader, {
        clozeMode,
        forAnki,
      });

      // For Anki .apkg export, preserve cloze trigger cleanly wrapping the pure SVG
      if (forAnki && clozeIndex) {
        result += `{{c${clozeIndex}::${svgHtml}}}`;
      } else {
        result += svgHtml;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao compilar Typst";
      result += `<span style="color:#991b1b;font-family:monospace;font-size:0.85em;" title="${escapeHtml(message)}">${escapeHtml(htmlToTypstSource(match.code) || match.fullMatch)}</span>`;
    }
    cursor = match.end;
  }

  result += content.slice(cursor);
  return result;
}
