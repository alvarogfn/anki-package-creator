export type HighlightTokenType =
  | "mjx-bg"
  | "typst-bg"
  | "mjx-delim"
  | "typst-delim"
  | "cmd"
  | "comment"
  | "string"
  | "number"
  | "brace"
  | "op";

export interface HighlightSpan {
  start: number;
  end: number;
  type: HighlightTokenType;
}

const MATH_OR_TYPST_BLOCK_REGEX =
  /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$(?!\$)[^$]+?(?<!\$)\$)/g;

const LATEX_INNER_REGEX =
  /(%[^\n]*|\\(?:[a-zA-Z]+|[^a-zA-Z\s])|\d+(?:\.\d+)?|[{}[\]()]|[+\-*/=^_&<>~]+)/g;

const TYPST_INNER_REGEX =
  /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|#[a-zA-Z_][\w-]*|\b(?:let|set|show|import|include|if|else|for|in|while|return|and|or|not|true|false|none|auto)\b|\d+(?:\.\d+)?(?:pt|em|px|cm|mm|%|deg|rad)?|[{}[\]()]|[+\-*/=^_&<>:.,]+)/g;

function pushInnerTokens(
  innerText: string,
  baseOffset: number,
  mode: "latex" | "typst",
  out: HighlightSpan[],
) {
  const regex = mode === "latex" ? LATEX_INNER_REGEX : TYPST_INNER_REGEX;
  regex.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(innerText)) !== null) {
    const token = match[0];
    const start = baseOffset + match.index;
    const end = start + token.length;

    let type: HighlightTokenType = "op";
    if (mode === "latex") {
      if (token.startsWith("%")) type = "comment";
      else if (token.startsWith("\\")) type = "cmd";
      else if (/^\d/.test(token)) type = "number";
      else if (/^[{}[\]()]$/.test(token)) type = "brace";
      else type = "op";
    } else {
      if (token.startsWith("//")) type = "comment";
      else if (token.startsWith('"')) type = "string";
      else if (token.startsWith("#") || /^[a-z]+$/.test(token)) type = "cmd";
      else if (/^\d/.test(token)) type = "number";
      else if (/^[{}[\]()]$/.test(token)) type = "brace";
      else type = "op";
    }

    out.push({ start, end, type });
  }
}

export function tokenizeMathAndTypst(text: string): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  MATH_OR_TYPST_BLOCK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MATH_OR_TYPST_BLOCK_REGEX.exec(text)) !== null) {
    const full = match[0];
    const start = match.index;
    const end = start + full.length;

    let delimLen = 2;
    let isTypst = false;

    if (full.startsWith("\\(") && full.endsWith("\\)")) {
      delimLen = 2;
      isTypst = false;
    } else if (full.startsWith("\\[") && full.endsWith("\\]")) {
      delimLen = 2;
      isTypst = false;
    } else if (full.startsWith("$$") && full.endsWith("$$") && full.length >= 4) {
      delimLen = 2;
      isTypst = true;
    } else if (full.startsWith("$") && full.endsWith("$") && full.length >= 2) {
      delimLen = 1;
      isTypst = true;
    } else {
      continue;
    }

    spans.push({ start, end, type: isTypst ? "typst-bg" : "mjx-bg" });
    spans.push({ start, end: start + delimLen, type: isTypst ? "typst-delim" : "mjx-delim" });
    spans.push({ start: end - delimLen, end, type: isTypst ? "typst-delim" : "mjx-delim" });

    const inner = full.slice(delimLen, full.length - delimLen);
    if (inner) {
      pushInnerTokens(inner, start + delimLen, isTypst ? "typst" : "latex", spans);
    }
  }

  return spans;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Renders plain code text with syntax-highlighted spans for MathJax and Typst blocks.
 * Used as the synchronized backdrop inside the Code mode textarea editor.
 */
export function renderHighlightedHtml(text: string): string {
  const spans = tokenizeMathAndTypst(text);
  const fgSpans = spans.filter((s) => s.type !== "mjx-bg" && s.type !== "typst-bg");

  if (fgSpans.length === 0) {
    return escapeHtml(text) + (text.endsWith("\n") ? " " : "");
  }

  let html = "";
  let cursor = 0;

  for (const span of fgSpans) {
    if (span.start < cursor) continue;
    if (span.start > cursor) {
      html += escapeHtml(text.slice(cursor, span.start));
    }
    html += `<span class="hl-tok-${span.type}">${escapeHtml(text.slice(span.start, span.end))}</span>`;
    cursor = span.end;
  }

  if (cursor < text.length) {
    html += escapeHtml(text.slice(cursor));
  }

  // Trailing space ensures the final empty newline keeps identical height to textarea
  if (text.endsWith("\n")) {
    html += " ";
  }
  return html;
}

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

const HIGHLIGHT_TYPES: HighlightTokenType[] = [
  "mjx-bg",
  "typst-bg",
  "mjx-delim",
  "typst-delim",
  "cmd",
  "comment",
  "string",
  "number",
  "brace",
  "op",
];

// Keep a registry per editor root so multiple Lexical editors coexist without wiping each other
const editorRangesMap = new Map<HTMLElement, Map<HighlightTokenType, Range[]>>();

function supportsCssHighlights(): boolean {
  return (
    typeof window !== "undefined" &&
    "CSS" in window &&
    "highlights" in CSS &&
    typeof Highlight === "function"
  );
}

function collectEditorText(root: HTMLElement): { text: string; segments: TextSegment[] } {
  const segments: TextSegment[] = [];
  let text = "";

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current: Node | null;
  let lastBlock: Element | null = null;

  while ((current = walker.nextNode()) !== null) {
    const textNode = current as Text;
    const block = textNode.parentElement?.closest("p, div, li, h1, h2, h3, h4, blockquote");
    if (lastBlock && block && block !== lastBlock) {
      text += "\n";
    }
    lastBlock = block ?? lastBlock;

    const start = text.length;
    text += textNode.data;
    segments.push({ node: textNode, start, end: text.length });
  }

  return { text, segments };
}

function findPoint(segments: TextSegment[], offset: number): { node: Text; offset: number } | null {
  for (const seg of segments) {
    if (offset >= seg.start && offset <= seg.end) {
      return { node: seg.node, offset: offset - seg.start };
    }
  }
  return null;
}

function rebuildGlobalHighlights() {
  if (!supportsCssHighlights()) return;

  for (const type of HIGHLIGHT_TYPES) {
    const allRanges: Range[] = [];
    for (const [el, map] of editorRangesMap.entries()) {
      if (!el.isConnected) {
        editorRangesMap.delete(el);
        continue;
      }
      const ranges = map.get(type);
      if (ranges) allRanges.push(...ranges);
    }

    const name = `apc-${type}`;
    if (allRanges.length > 0) {
      CSS.highlights.set(name, new Highlight(...allRanges));
    } else {
      CSS.highlights.delete(name);
    }
  }
}

export function updateEditorCssHighlights(root: HTMLElement) {
  if (!supportsCssHighlights()) return;

  const { text, segments } = collectEditorText(root);
  const spans = tokenizeMathAndTypst(text);
  const byType = new Map<HighlightTokenType, Range[]>();

  for (const span of spans) {
    const startPt = findPoint(segments, span.start);
    const endPt = findPoint(segments, span.end);
    if (!startPt || !endPt) continue;

    try {
      const range = new Range();
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, endPt.offset);
      const list = byType.get(span.type) ?? [];
      list.push(range);
      byType.set(span.type, list);
    } catch {
      // Ignore transient DOM offset mismatches during rapid typing
    }
  }

  editorRangesMap.set(root, byType);
  rebuildGlobalHighlights();
}

export function clearEditorCssHighlights(root: HTMLElement) {
  if (!supportsCssHighlights()) return;
  editorRangesMap.delete(root);
  rebuildGlobalHighlights();
}
