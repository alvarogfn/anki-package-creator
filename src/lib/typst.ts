import { $typst } from "@myriaddreamin/typst.ts";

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
 * - Block: `$$ ... $$` (multiline or with inner whitespace around expression)
 * - Inline: `$$...$$` (compact) or `$...$` (single dollar)
 */
const TYPST_TOKEN_REGEX =
  /(\$\$\s*\n[\s\S]+?\n\s*\$\$|\$\$\s+[\s\S]+?\s+\$\$|\$\$[^\n$]+?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$)/g;

export function hasTypst(content: string): boolean {
  TYPST_TOKEN_REGEX.lastIndex = 0;
  return TYPST_TOKEN_REGEX.test(content);
}

function isTypstMarkup(code: string): boolean {
  const trimmed = code.trim();
  return (
    trimmed.startsWith("#") ||
    /\b(set|let|import|rect|circle|polygon|grid|box|stack|line|curve|table)\s*[(\s]/.test(trimmed)
  );
}

function buildTypstSource(rawCode: string, display: boolean): string {
  const code = rawCode.trim();
  const body = isTypstMarkup(code) ? code : display ? `$ ${code} $` : `$${code}$`;
  return `#set page(width: auto, height: auto, margin: 0.2em, fill: none)
#set text(size: 11pt, fill: rgb("#1c1917"))
${body}`;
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

export async function compileTypstToSvg(code: string, display: boolean): Promise<string> {
  const cacheKey = `${display ? "block" : "inline"}:${code.trim()}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  ensureTypstInitialized();
  const source = buildTypstSource(code, display);
  const svg = await $typst.svg({ mainContent: source });
  const wrapped = normalizeInlineSvg(svg, display);
  svgCache.set(cacheKey, wrapped);
  return wrapped;
}

interface TypstMatch {
  fullMatch: string;
  start: number;
  end: number;
  code: string;
  display: boolean;
}

function findTypstMatches(content: string): TypstMatch[] {
  const matches: TypstMatch[] = [];
  TYPST_TOKEN_REGEX.lastIndex = 0;

  let m: RegExpExecArray | null;
  while ((m = TYPST_TOKEN_REGEX.exec(content)) !== null) {
    const fullMatch = m[0];
    let code = fullMatch;
    let display = false;

    if (fullMatch.startsWith("$$") && fullMatch.endsWith("$$")) {
      const inner = fullMatch.slice(2, -2);
      // Multiline or whitespace-padded `$$ ... $$` renders as block; compact `$$...$$` as inline
      display = inner.includes("\n") || (/^\s/.test(inner) && /\s$/.test(inner));
      code = inner;
    } else if (fullMatch.startsWith("$") && fullMatch.endsWith("$")) {
      code = fullMatch.slice(1, -1);
      display = false;
    }

    matches.push({
      fullMatch,
      start: m.index,
      end: m.index + fullMatch.length,
      code,
      display,
    });
  }

  return matches;
}

/**
 * Replaces every Typst token in `content` with compiled inline SVG markup.
 * Intended for both live preview and Anki `.apkg` export (since Anki lacks native Typst).
 */
export async function renderTypstTokensToSvg(content: string): Promise<string> {
  const matches = findTypstMatches(content);
  if (matches.length === 0) return content;

  let result = "";
  let cursor = 0;

  for (const match of matches) {
    result += content.slice(cursor, match.start);
    try {
      const svgHtml = await compileTypstToSvg(match.code, match.display);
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
