import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $createParagraphNode, $createTextNode, $getNodeByKey, type NodeKey } from "lexical";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  getActiveAppTheme,
  highlightStandaloneCode,
  observeThemeChange,
  onShikiReady,
} from "../lib/syntaxHighlight";

export type FormulaBlockKind = "mjx-block" | "typst-math-block" | "typst-doc";
export type FormulaInlineKind = "mjx-inline" | "typst-inline";

const BLOCK_META: Record<
  FormulaBlockKind,
  { label: string; delims: string; lang: "latex" | "typst"; placeholder: string; accent: string }
> = {
  "mjx-block": {
    label: "MathJax",
    delims: "\\[ \\]",
    lang: "latex",
    placeholder: "\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}",
    accent: "mjx",
  },
  "typst-math-block": {
    label: "Typst Math",
    delims: "$ $",
    lang: "typst",
    placeholder: "integral_0^1 x^2 dif x = 1/3",
    accent: "typst",
  },
  "typst-doc": {
    label: "Typst Doc",
    delims: "$$ $$",
    lang: "typst",
    placeholder: "#cetz.canvas({\n  import cetz.draw: *\n  ...\n})",
    accent: "typst",
  },
};

const INLINE_META: Record<
  FormulaInlineKind,
  { open: string; close: string; lang: "latex" | "typst"; accent: "mjx" | "typst" }
> = {
  "mjx-inline": { open: "\\(", close: "\\)", lang: "latex", accent: "mjx" },
  "typst-inline": { open: "$", close: "$", lang: "typst", accent: "typst" },
};

function useShikiThemeState() {
  const [shikiTick, setShikiTick] = useState(0);
  const [theme, setTheme] = useState<"light" | "dark">(getActiveAppTheme);

  useEffect(() => {
    const offShiki = onShikiReady(() => setShikiTick((n) => n + 1));
    const offTheme = observeThemeChange(() => setTheme(getActiveAppTheme()));
    return () => {
      offShiki();
      offTheme();
    };
  }, []);

  return { shikiTick, theme };
}

interface EditableCodeNode {
  setCode: (code: string) => void;
}

export function FormulaBlockWidget({
  nodeKey,
  kind,
  initialCode,
  autoFocus,
}: {
  nodeKey: NodeKey;
  kind: FormulaBlockKind;
  initialCode: string;
  autoFocus?: boolean;
}) {
  const [editor] = useLexicalComposerContext();
  const [code, setCode] = useState(initialCode);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { shikiTick, theme } = useShikiThemeState();
  const meta = BLOCK_META[kind];

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 44)}px`;
  }, [code]);

  const highlightedHtml = useMemo(
    () => highlightStandaloneCode(code, meta.lang, theme),
    // shikiTick forces re-highlight after lazy load completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, meta.lang, shikiTick, theme],
  );

  function commitCode(next: string) {
    setCode(next);
    editor.update(() => {
      const node = $getNodeByKey(nodeKey) as unknown as EditableCodeNode | null;
      if (node && typeof node.setCode === "function") {
        node.setCode(next);
      }
    });
  }

  function removeNode() {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) node.remove();
    });
    editor.focus();
  }

  function exitBlockBelow() {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node) return;
      const nextSibling = node.getNextSibling();
      if (nextSibling) {
        nextSibling.selectStart();
      } else {
        const para = $createParagraphNode();
        node.insertAfter(para);
        para.selectStart();
      }
    });
    requestAnimationFrame(() => editor.focus());
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    e.stopPropagation();
    if ((e.key === "Enter" && e.shiftKey) || e.key === "Escape") {
      e.preventDefault();
      exitBlockBelow();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      commitCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = start + 2;
        el.selectionEnd = start + 2;
      });
    } else if (e.key === "Backspace" && code.length === 0) {
      e.preventDefault();
      removeNode();
    }
  }

  const isTypst = meta.accent === "typst";

  return (
    <div
      contentEditable={false}
      onMouseDown={(e) => e.stopPropagation()}
      className={[
        "formula-mini-block my-2 overflow-hidden rounded-xl border transition-colors",
        isTypst
          ? "formula-mini-typst border-teal-200/90 bg-teal-50/25 focus-within:border-teal-400"
          : "formula-mini-mjx border-amber-200/90 bg-amber-50/25 focus-within:border-amber-400",
      ].join(" ")}
    >
      <div className="formula-mini-header flex items-center justify-between gap-2 border-b border-stone-200/70 bg-stone-50/80 px-2.5 py-1">
        <div className="flex items-center gap-1.5">
          <span
            className={[
              "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide",
              isTypst ? "bg-teal-50 text-teal-800" : "bg-amber-50 text-amber-800",
            ].join(" ")}
          >
            {meta.label}
          </span>
          <span className="font-mono text-[10px] text-stone-400">{meta.delims}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[10px] text-stone-400 sm:inline">
            Shift+Enter sair
          </span>
          <button
            type="button"
            title="Remover bloco"
            onClick={removeNode}
            className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] leading-none text-stone-400 transition-colors hover:bg-red-50 hover:text-red-700"
          >
            ×
          </button>
        </div>
      </div>

      <div className="formula-mini-body relative bg-white">
        <pre
          aria-hidden="true"
          className="pointer-events-none m-0 min-h-[44px] w-full overflow-hidden whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-[12.5px] leading-relaxed text-stone-900"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
        <textarea
          ref={textareaRef}
          value={code}
          rows={kind === "typst-doc" ? 3 : 1}
          spellCheck={false}
          placeholder={meta.placeholder}
          onChange={(e) => commitCode(e.target.value)}
          onKeyDown={handleKeyDown}
          onCopy={(e) => e.stopPropagation()}
          onCut={(e) => e.stopPropagation()}
          onPaste={(e) => e.stopPropagation()}
          className="absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent px-3 py-2.5 font-mono text-[12.5px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
        />
      </div>
    </div>
  );
}

export function FormulaInlineWidget({
  nodeKey,
  kind,
  initialCode,
  autoFocus,
}: {
  nodeKey: NodeKey;
  kind: FormulaInlineKind;
  initialCode: string;
  autoFocus?: boolean;
}) {
  const [editor] = useLexicalComposerContext();
  const [code, setCode] = useState(initialCode);
  const inputRef = useRef<HTMLInputElement>(null);
  const { shikiTick, theme } = useShikiThemeState();
  const meta = INLINE_META[kind];

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const highlightedHtml = useMemo(
    () => highlightStandaloneCode(code || " ", meta.lang, theme),
    // shikiTick forces re-highlight after lazy load completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, meta.lang, shikiTick, theme],
  );

  function commitCode(next: string) {
    setCode(next);
    editor.update(() => {
      const node = $getNodeByKey(nodeKey) as unknown as EditableCodeNode | null;
      if (node && typeof node.setCode === "function") {
        node.setCode(next);
      }
    });
  }

  function removeNode() {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (node) node.remove();
    });
    editor.focus();
  }

  function exitInline() {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node) return;
      const nextSibling = node.getNextSibling();
      if (nextSibling) {
        nextSibling.selectStart();
      } else {
        const textNode = $createTextNode(" ");
        node.insertAfter(textNode);
        textNode.selectEnd();
      }
    });
    requestAnimationFrame(() => editor.focus());
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    e.stopPropagation();
    if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      exitInline();
      return;
    }
    if (
      e.key === "ArrowRight" &&
      e.currentTarget.selectionStart === code.length &&
      e.currentTarget.selectionEnd === code.length
    ) {
      e.preventDefault();
      exitInline();
      return;
    }
    if (e.key === "Backspace" && code.length === 0) {
      e.preventDefault();
      removeNode();
    }
  }

  const isTypst = meta.accent === "typst";

  return (
    <span
      contentEditable={false}
      onMouseDown={(e) => e.stopPropagation()}
      className={[
        "formula-inline-pill mx-0.5 inline-flex max-w-full items-center rounded-md border px-1 py-0 align-baseline font-mono text-[12.5px] leading-snug transition-colors",
        isTypst
          ? "formula-mini-typst border-teal-200 bg-teal-50/40 focus-within:border-teal-400"
          : "formula-mini-mjx border-amber-200 bg-amber-50/40 focus-within:border-amber-400",
      ].join(" ")}
    >
      <span
        className={[
          "select-none pr-0.5 text-[11px] font-semibold opacity-75",
          isTypst ? "text-teal-700" : "text-amber-700",
        ].join(" ")}
      >
        {meta.open}
      </span>

      <span className="relative inline-grid min-w-[2.2ch] items-center">
        <span
          aria-hidden="true"
          className="col-start-1 row-start-1 whitespace-pre px-0.5 font-mono text-[12.5px] text-stone-900"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
        <input
          ref={inputRef}
          type="text"
          value={code}
          spellCheck={false}
          aria-label={isTypst ? "Fórmula Typst inline" : "Fórmula MathJax inline"}
          onChange={(e) => commitCode(e.target.value)}
          onKeyDown={handleKeyDown}
          onCopy={(e) => e.stopPropagation()}
          onCut={(e) => e.stopPropagation()}
          onPaste={(e) => e.stopPropagation()}
          className="col-start-1 row-start-1 w-full min-w-0 border-0 bg-transparent px-0.5 font-mono text-[12.5px] text-transparent caret-stone-900 outline-none"
        />
      </span>

      <span
        className={[
          "select-none pl-0.5 text-[11px] font-semibold opacity-75",
          isTypst ? "text-teal-700" : "text-amber-700",
        ].join(" ")}
      >
        {meta.close}
      </span>
    </span>
  );
}
