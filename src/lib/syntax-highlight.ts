import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

type AppTheme = "dark" | "light";
type ShikiThemeName = "github-dark" | "github-light";

const SHIKI_THEMES: Record<AppTheme, ShikiThemeName> = {
  dark: "github-dark",
  light: "github-light",
};

const DELIM_COLORS: Record<AppTheme, { mjx: string; typst: string }> = {
  dark: { mjx: "#fbbf24", typst: "#2dd4bf" },
  light: { mjx: "#b45309", typst: "#0f766e" },
};

const MATH_OR_TYPST_BLOCK_REGEX =
  /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$(?!\$)[^$]+?(?<!\$)\$)/g;

let highlighterInstance: HighlighterCore | null = null;
let highlighterPromise: null | Promise<HighlighterCore> = null;
const readyListeners = new Set<() => void>();

export function getActiveAppTheme(): AppTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ||
    document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function ensureShikiReady(): Promise<HighlighterCore> {
  if (highlighterInstance) return Promise.resolve(highlighterInstance);
  if (highlighterPromise) return highlighterPromise;

  highlighterPromise = createHighlighterCore({
    engine: createJavaScriptRegexEngine({ forgiving: true }),
    langs: [
      import("shiki/langs/latex.mjs"),
      import("shiki/langs/typst.mjs"),
      import("shiki/langs/css.mjs"),
    ],
    themes: [import("shiki/themes/github-light.mjs"), import("shiki/themes/github-dark.mjs")],
  }).then((hl) => {
    highlighterInstance = hl;
    for (const cb of readyListeners) {
      cb();
    }
    readyListeners.clear();
    return hl;
  });

  return highlighterPromise;
}

export function onShikiReady(callback: () => void): () => void {
  if (highlighterInstance) {
    callback();
    return () => {};
  }
  readyListeners.add(callback);
  void ensureShikiReady();
  return () => {
    readyListeners.delete(callback);
  };
}

export function observeThemeChange(callback: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(() => callback());
  observer.observe(document.documentElement, {
    attributeFilter: ["class", "data-theme"],
    attributes: true,
  });
  return () => observer.disconnect();
}

export interface ShikiColorSpan {
  bg?: "mjx" | "typst";
  bold?: boolean;
  color: string;
  end: number;
  italic?: boolean;
  start: number;
}

function tokenizeInnerWithShiki(
  inner: string,
  baseOffset: number,
  lang: "latex" | "typst",
  theme: ShikiThemeName,
  out: ShikiColorSpan[],
) {
  const hl = highlighterInstance;
  if (!hl || !inner) return;

  // Wrap Typst math mode contents in `$...$` for grammar accuracy when inside `$math$` / `$ math $`
  // Keep exact character offsets by tokenizing the raw inner text directly.
  const result = hl.codeToTokens(inner, { lang, theme });
  let lineOffset = baseOffset;

  for (let i = 0; i < result.tokens.length; i += 1) {
    const line = result.tokens[i] ?? [];
    for (const tok of line) {
      if (tok.content.length > 0 && tok.color) {
        out.push({
          bold: tok.fontStyle ? (tok.fontStyle & 2) !== 0 : false,
          color: tok.color.toLowerCase(),
          end: lineOffset + tok.content.length,
          italic: tok.fontStyle ? (tok.fontStyle & 1) !== 0 : false,
          start: lineOffset,
        });
      }
      lineOffset += tok.content.length;
    }
    if (i < result.tokens.length - 1) {
      // Account for newline delimiter between tokenized lines
      lineOffset += 1;
    }
  }
}

export function tokenizeMathAndTypst(
  text: string,
  appTheme: AppTheme = getActiveAppTheme(),
): {
  backgrounds: Array<{ end: number; kind: "mjx" | "typst"; start: number }>;
  spans: ShikiColorSpan[];
} {
  const spans: ShikiColorSpan[] = [];
  const backgrounds: Array<{ end: number; kind: "mjx" | "typst"; start: number }> = [];
  const shikiTheme = SHIKI_THEMES[appTheme];
  const delimColors = DELIM_COLORS[appTheme];

  MATH_OR_TYPST_BLOCK_REGEX.lastIndex = 0;
  let match: null | RegExpExecArray;

  while ((match = MATH_OR_TYPST_BLOCK_REGEX.exec(text)) !== null) {
    const full = match[0];
    const start = match.index;
    const end = start + full.length;

    let delimLen = 2;
    let isTypst = false;

    if (
      (full.startsWith("\\(") && full.endsWith("\\)")) ||
      (full.startsWith("\\[") && full.endsWith("\\]"))
    ) {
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

    const kind = isTypst ? "typst" : "mjx";
    backgrounds.push({ end, kind, start });

    const dColor = delimColors[kind];
    spans.push({ bold: true, color: dColor, end: start + delimLen, start });
    spans.push({ bold: true, color: dColor, end, start: end - delimLen });

    const inner = full.slice(delimLen, full.length - delimLen);
    if (inner) {
      tokenizeInnerWithShiki(
        inner,
        start + delimLen,
        isTypst ? "typst" : "latex",
        shikiTheme,
        spans,
      );
    }
  }

  return { backgrounds, spans };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Renders plain code text with Shiki inline token colors for MathJax and Typst blocks.
 * Used as the synchronized backdrop inside the Code mode textarea editor.
 */
export function renderHighlightedHtml(
  text: string,
  appTheme: AppTheme = getActiveAppTheme(),
): string {
  const { spans } = tokenizeMathAndTypst(text, appTheme);

  if (spans.length === 0) {
    return escapeHtml(text) + (text.endsWith("\n") ? " " : "");
  }

  let html = "";
  let cursor = 0;

  for (const span of spans) {
    if (span.start < cursor) continue;
    if (span.start > cursor) {
      html += escapeHtml(text.slice(cursor, span.start));
    }
    const styles = [`color:${span.color}`];
    if (span.bold) styles.push("font-weight:600");
    if (span.italic) styles.push("font-style:italic");
    html += `<span style="${styles.join(";")}">${escapeHtml(text.slice(span.start, span.end))}</span>`;
    cursor = span.end;
  }

  if (cursor < text.length) {
    html += escapeHtml(text.slice(cursor));
  }

  if (text.endsWith("\n")) {
    html += " ";
  }
  return html;
}

/**
 * Highlights raw inner formula/document code directly with Shiki (latex or typst).
 * Used inside Lexical FormulaBlockNode / FormulaInlineNode mini-editor boxes.
 */
export function highlightStandaloneCode(
  code: string,
  lang: "css" | "latex" | "typst",
  appTheme: AppTheme = getActiveAppTheme(),
): string {
  const hl = highlighterInstance;
  if (!hl || !code) {
    return escapeHtml(code) + (code.endsWith("\n") ? " " : "");
  }

  const shikiTheme = SHIKI_THEMES[appTheme];
  const result = hl.codeToTokens(code, { lang, theme: shikiTheme });
  const lines = result.tokens.map((line) =>
    line
      .map((tok) => {
        if (!tok.content) return "";
        if (!tok.color) return escapeHtml(tok.content);
        const styles = [`color:${tok.color.toLowerCase()}`];
        if (tok.fontStyle && (tok.fontStyle & 2) !== 0) styles.push("font-weight:600");
        if (tok.fontStyle && (tok.fontStyle & 1) !== 0) styles.push("font-style:italic");
        return `<span style="${styles.join(";")}">${escapeHtml(tok.content)}</span>`;
      })
      .join(""),
  );

  return lines.join("\n") + (code.endsWith("\n") ? " " : "");
}

/* ============================================================================
   CSS Custom Highlight API for Lexical (zero DOM mutation, zero .apkg pollution)
   ============================================================================ */

interface TextSegment {
  end: number;
  node: Text;
  start: number;
}

const editorRangesMap = new Map<HTMLElement, Map<string, Range[]>>();
const registeredHighlightNames = new Set<string>();
const injectedStyleKeys = new Set<string>();
let highlightStyleEl: HTMLStyleElement | null = null;

function supportsCssHighlights(): boolean {
  return (
    typeof window !== "undefined" &&
    "CSS" in window &&
    "highlights" in CSS &&
    typeof Highlight === "function"
  );
}

function ensureStyleElement(): HTMLStyleElement | null {
  if (typeof document === "undefined") return null;
  if (highlightStyleEl && highlightStyleEl.isConnected) return highlightStyleEl;
  const existing = document.getElementById("apc-shiki-highlights");
  if (existing instanceof HTMLStyleElement) {
    highlightStyleEl = existing;
    return existing;
  }
  const el = document.createElement("style");
  el.id = "apc-shiki-highlights";
  document.head.appendChild(el);
  highlightStyleEl = el;
  return el;
}

function colorToHighlightKey(color: string, bold?: boolean, italic?: boolean): string {
  const safe = color.replace(/[^a-z0-9]/gi, "");
  return `apc-s-${safe}${bold ? "-b" : ""}${italic ? "-i" : ""}`;
}

function ensureHighlightCssRule(key: string, color: string, bold?: boolean, italic?: boolean) {
  if (injectedStyleKeys.has(key)) return;
  const styleEl = ensureStyleElement();
  if (!styleEl) return;

  injectedStyleKeys.add(key);
  const rules = [`color: ${color};`];
  if (bold) rules.push("font-weight: 600;");
  if (italic) rules.push("font-style: italic;");
  styleEl.textContent += `::highlight(${key}) { ${rules.join(" ")} }\n`;
}

function collectEditorText(root: HTMLElement): { segments: TextSegment[]; text: string } {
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
    segments.push({ end: text.length, node: textNode, start });
  }

  return { segments, text };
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

  const aggregated = new Map<string, Range[]>();
  for (const [el, map] of editorRangesMap.entries()) {
    if (!el.isConnected) {
      editorRangesMap.delete(el);
      continue;
    }
    for (const [name, ranges] of map.entries()) {
      const target = aggregated.get(name) ?? [];
      target.push(...ranges);
      aggregated.set(name, target);
    }
  }

  for (const oldName of Array.from(registeredHighlightNames)) {
    if (!aggregated.has(oldName)) {
      CSS.highlights.delete(oldName);
      registeredHighlightNames.delete(oldName);
    }
  }

  for (const [name, ranges] of aggregated.entries()) {
    if (ranges.length > 0) {
      CSS.highlights.set(name, new Highlight(...ranges));
      registeredHighlightNames.add(name);
    }
  }
}

export function updateEditorCssHighlights(root: HTMLElement) {
  if (!supportsCssHighlights()) return;

  const appTheme = getActiveAppTheme();
  const { segments, text } = collectEditorText(root);
  const { backgrounds, spans } = tokenizeMathAndTypst(text, appTheme);
  const byName = new Map<string, Range[]>();

  for (const bg of backgrounds) {
    const startPt = findPoint(segments, bg.start);
    const endPt = findPoint(segments, bg.end);
    if (!startPt || !endPt) continue;
    try {
      const range = new Range();
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, endPt.offset);
      const name = bg.kind === "typst" ? "apc-typst-bg" : "apc-mjx-bg";
      const list = byName.get(name) ?? [];
      list.push(range);
      byName.set(name, list);
    } catch {
      // Ignore transient offset mismatches while typing
    }
  }

  for (const span of spans) {
    const startPt = findPoint(segments, span.start);
    const endPt = findPoint(segments, span.end);
    if (!startPt || !endPt) continue;

    const name = colorToHighlightKey(span.color, span.bold, span.italic);
    ensureHighlightCssRule(name, span.color, span.bold, span.italic);

    try {
      const range = new Range();
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, endPt.offset);
      const list = byName.get(name) ?? [];
      list.push(range);
      byName.set(name, list);
    } catch {
      // Ignore transient offset mismatches while typing
    }
  }

  editorRangesMap.set(root, byName);
  rebuildGlobalHighlights();
}

export function clearEditorCssHighlights(root: HTMLElement) {
  if (!supportsCssHighlights()) return;
  editorRangesMap.delete(root);
  rebuildGlobalHighlights();
}
