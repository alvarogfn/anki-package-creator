import { $typst } from "@myriaddreamin/typst.ts";
import { DEFAULT_TYPST_HEADER } from "./schemas";

const COMPILER_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-web-compiler@0.7.0/pkg/typst_ts_web_compiler_bg.wasm";
const RENDERER_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@myriaddreamin/typst-ts-renderer@0.7.0/pkg/typst_ts_renderer_bg.wasm";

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

export type TypstMode = "doc" | "block-math" | "inline-math";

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

function buildTypstSource(rawCode: string, mode: TypstMode, typstHeader: string): string {
  const header = typstHeader.trim() || DEFAULT_TYPST_HEADER;
  const code = htmlToTypstSource(rawCode);

  if (mode === "doc") {
    // Full Typst document: arbitrary markup, lilaq/cetz/cetz-plot, tables, etc.
    return `${header}\n\n${code}`;
  }

  if (mode === "block-math") {
    // Display math block: `$ math $`
    return `${header}\n\n$ ${code} $`;
  }

  // Inline math: `$math$` (allow direct markup if starting with `#`)
  const body = code.startsWith("#") ? code : `$${code}$`;
  return `${header}\n\n${body}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function normalizeInlineSvg(svgMarkup: string, display: boolean): string {
  const cleaned = svgMarkup.trim();
  if (display) {
    return `<div class="typst-block" style="margin: 0.65em 0; text-align: center; overflow-x: auto;">${cleaned}</div>`;
  }
  return `<span class="typst-inline" style="display: inline-block; vertical-align: middle; line-height: 0;">${cleaned}</span>`;
}

export async function compileTypstToSvg(
  code: string,
  mode: TypstMode,
  typstHeader: string = DEFAULT_TYPST_HEADER,
): Promise<string> {
  const cleanCode = htmlToTypstSource(code);
  const headerKey = typstHeader.trim();
  const cacheKey = `${mode}:${headerKey.length}:${headerKey}:${cleanCode}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  ensureTypstInitialized();
  const source = buildTypstSource(cleanCode, mode, headerKey);
  const svg = await $typst.svg({ mainContent: source });
  const wrapped = normalizeInlineSvg(svg, mode !== "inline-math");
  svgCache.set(cacheKey, wrapped);
  return wrapped;
}

interface TypstMatch {
  fullMatch: string;
  start: number;
  end: number;
  code: string;
  mode: TypstMode;
}

function findTypstMatches(content: string): TypstMatch[] {
  const matches: TypstMatch[] = [];
  TYPST_BLOCK_HTML_REGEX.lastIndex = 0;

  let m: RegExpExecArray | null;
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
      fullMatch,
      start: m.index,
      end: m.index + fullMatch.length,
      code,
      mode,
    });
  }

  return matches;
}

/**
 * Replaces every Typst token in `content` with compiled inline SVG markup.
 * Handles `$math$` (inline), `$ math $` (display block), and `$$ ... $$` (document).
 */
export async function renderTypstTokensToSvg(
  content: string,
  options?: { typstHeader?: string },
): Promise<string> {
  const matches = findTypstMatches(content);
  if (matches.length === 0) return content;

  const typstHeader = options?.typstHeader ?? DEFAULT_TYPST_HEADER;
  let result = "";
  let cursor = 0;

  for (const match of matches) {
    result += content.slice(cursor, match.start);
    try {
      const svgHtml = await compileTypstToSvg(match.code, match.mode, typstHeader);
      result += svgHtml;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao compilar Typst";
      result += `<span style="display:inline-block;max-width:100%;overflow-wrap:anywhere;background-color:#fef2f2;color:#991b1b;font-family:monospace;font-size:0.85em;padding:2px 6px;border-radius:4px;" title="${escapeHtml(message)}">${escapeHtml(htmlToTypstSource(match.code) || match.fullMatch)} (${escapeHtml(message)})</span>`;
    }
    cursor = match.end;
  }

  result += content.slice(cursor);
  return result;
}
