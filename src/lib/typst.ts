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
 * Matches Typst notation:
 * - Block (`$$ ... $$`, multiline or whitespace-padded): compiled as a FULL Typst document using `typstHeader`.
 * - Inline (`$$...$$` compact or `$...$` single dollar): compiled as inline Typst math (or markup if starting with `#`).
 */
const TYPST_TOKEN_REGEX =
  /(\$\$\s*\n[\s\S]+?\n\s*\$\$|\$\$\s+[\s\S]+?\s+\$\$|\$\$[^\n$]+?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$)/g;

export function hasTypst(content: string): boolean {
  TYPST_TOKEN_REGEX.lastIndex = 0;
  return TYPST_TOKEN_REGEX.test(content);
}

function buildTypstSource(rawCode: string, isDocumentBlock: boolean, typstHeader: string): string {
  const header = typstHeader.trim() || DEFAULT_TYPST_HEADER;
  const code = rawCode.trim();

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
  const headerKey = typstHeader.trim();
  const cacheKey = `${isDocumentBlock ? "doc" : "inline"}:${headerKey.length}:${headerKey}:${code.trim()}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  ensureTypstInitialized();
  const source = buildTypstSource(code, isDocumentBlock, headerKey);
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
  TYPST_TOKEN_REGEX.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = TYPST_TOKEN_REGEX.exec(content)) !== null) {
    const fullMatch = m[0];
    let code = fullMatch;
    let isDocumentBlock = false;

    if (fullMatch.startsWith("$$") && fullMatch.endsWith("$$")) {
      const inner = fullMatch.slice(2, -2);
      // Multiline or whitespace-padded `$$ ... $$` is treated as a full Typst document
      isDocumentBlock = inner.includes("\n") || (/^\s/.test(inner) && /\s$/.test(inner));
      code = inner;
    } else if (fullMatch.startsWith("$") && fullMatch.endsWith("$")) {
      code = fullMatch.slice(1, -1);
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
 * Intended for both live preview and Anki `.apkg` export (since Anki lacks native Typst).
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
      result += `<span style="background-color:#fef2f2;color:#991b1b;font-family:monospace;font-size:0.85em;padding:1px 4px;border-radius:3px;" title="${escapeHtml(message)}">${escapeHtml(match.fullMatch)}</span>`;
    }
    cursor = match.end;
  }

  result += content.slice(cursor);
  return result;
}
