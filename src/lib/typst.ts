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
 * Matches Typst notation across plain text OR Lexical HTML paragraphs (`<p>$$</p><p>...</p><p>$$</p>`):
 * - Block: `$$ ... $$` spanning multiple lines/paragraphs or padded with whitespace/HTML breaks
 * - Inline: `$$...$$` (compact) or `$...$` (single dollar)
 */
const TYPST_BLOCK_HTML_REGEX =
  /(?:<p\b[^>]*>\s*\$\$\s*<\/p>([\s\S]+?)<p\b[^>]*>\s*\$\$\s*<\/p>|\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n<]+?)(?<!\s)\$)/gi;

export function hasTypst(content: string): boolean {
  TYPST_BLOCK_HTML_REGEX.lastIndex = 0;
  return TYPST_BLOCK_HTML_REGEX.test(content);
}

/**
 * Converts Lexical HTML fragments inside a Typst block back to clean plain Typst source code.
 */
function htmlToTypstSource(raw: string): string {
  // Replace block boundaries and line breaks with newlines before stripping tags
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

function buildTypstSource(rawCode: string, isDocumentBlock: boolean, typstHeader: string): string {
  const header = typstHeader.trim() || DEFAULT_TYPST_HEADER;
  const code = htmlToTypstSource(rawCode);

  if (isDocumentBlock) {
    // Full Typst document: user writes any Typst markup, lilaq/cetz/cetz-plot code, math, etc.
    return `${header}\n\n${code}`;
  }

  // Inline token: direct markup if starting with `#`, otherwise inline math
  const body = code.startsWith("#") ? code : `$${code}$`;
  return `${header}\n\n${body}`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function normalizeInlineSvg(svgMarkup: string, display: boolean): string {
  const cleaned = svgMarkup.trim();
  if (display) {
    return `<div style="margin: 0.65em 0; text-align: center; overflow-x: auto;">${cleaned}</div>`;
  }
  return `<span style="display: inline-block; vertical-align: middle; line-height: 0;">${cleaned}</span>`;
}

export async function compileTypstToSvg(
  code: string,
  isDocumentBlock: boolean,
  typstHeader: string = DEFAULT_TYPST_HEADER,
): Promise<string> {
  const cleanCode = htmlToTypstSource(code);
  const headerKey = typstHeader.trim();
  const cacheKey = `${isDocumentBlock ? "doc" : "inline"}:${headerKey.length}:${headerKey}:${cleanCode}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  ensureTypstInitialized();
  const source = buildTypstSource(cleanCode, isDocumentBlock, headerKey);
  const svg = await $typst.svg({ mainContent: source });
  const wrapped = normalizeInlineSvg(svg, isDocumentBlock);
  svgCache.set(cacheKey, wrapped);
  return wrapped;
}

interface TypstMatch {
  fullMatch: string;
  start: number;
  end: number;
  code: string;
  isDocumentBlock: boolean;
}

function findTypstMatches(content: string): TypstMatch[] {
  const matches: TypstMatch[] = [];
  TYPST_BLOCK_HTML_REGEX.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = TYPST_BLOCK_HTML_REGEX.exec(content)) !== null) {
    const fullMatch = m[0];
    const htmlParaBlock = m[1];
    const doubleDollarInner = m[2];
    const singleDollarInner = m[3];

    let code = "";
    let isDocumentBlock = false;

    if (htmlParaBlock !== undefined) {
      code = htmlParaBlock;
      isDocumentBlock = true;
    } else if (doubleDollarInner !== undefined) {
      code = doubleDollarInner;
      const containsHtmlBreaks = /<(?:br|\/p|p\b|\/div|div\b)/i.test(doubleDollarInner);
      isDocumentBlock =
        containsHtmlBreaks ||
        doubleDollarInner.includes("\n") ||
        (/^\s/.test(doubleDollarInner) && /\s$/.test(doubleDollarInner));
    } else if (singleDollarInner !== undefined) {
      code = singleDollarInner;
      isDocumentBlock = false;
    }

    matches.push({
      fullMatch,
      start: m.index,
      end: m.index + fullMatch.length,
      code,
      isDocumentBlock,
    });
  }

  return matches;
}

/**
 * Replaces every Typst token in `content` with compiled inline SVG markup.
 * Handles both plain text and Lexical HTML `<p>...</p>` blocks cleanly.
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
      const svgHtml = await compileTypstToSvg(match.code, match.isDocumentBlock, typstHeader);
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
