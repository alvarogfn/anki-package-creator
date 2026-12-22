import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $createParagraphNode, $createTextNode, $getNodeByKey, type NodeKey } from "lexical";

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
  const [isFocused, setIsFocused] = useState(Boolean(autoFocus));
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const { shikiTick, theme } = useShikiThemeState();
  const meta = BLOCK_META[kind];

  useEffect(() => {
    if (autoFocus && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [autoFocus]);

  const highlightedHtml = useMemo(
    () => highlightStandaloneCode(code, meta.lang, theme),
    // shikiTick forces re-highlight after lazy load completes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, meta.lang, shikiTick, theme],
  );

  // Keep textarea height synced to rendered <pre> height so wrapped/multiline code never clips
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const pre = preRef.current;
    if (!textarea || !pre) return;

    const syncHeight = () => {
      const nextHeight = Math.max(pre.scrollHeight, textarea.scrollHeight, 38);
      textarea.style.height = `${nextHeight}px`;
    };

    syncHeight();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(pre);
      return () => observer.disconnect();
    }
    return undefined;
  }, [code, highlightedHtml, isFocused]);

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
    textareaRef.current?.blur();
    setIsFocused(false);
    editor.update(
      () => {
        const node = $getNodeByKey(nodeKey);
        if (!node) return;
        const nextSibling = node.getNextSibling();
        if (nextSibling && nextSibling.getType() !== "formula-block") {
          nextSibling.selectStart();
        } else {
          const para = $createParagraphNode();
          node.insertAfter(para);
          para.selectStart();
        }
      },
      {
        discrete: true,
        onUpdate: () => {
          const rootEl = editor.getRootElement();
          rootEl?.focus();
          editor.focus();
        },
      },
    );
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
      role="group"
      aria-label={`${meta.label} (${meta.delims})`}
      onMouseDown={(e) => e.stopPropagation()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      className={[
        "formula-mini-block my-1.5 overflow-hidden rounded-lg border transition-colors",
        isFocused
          ? isTypst
            ? "formula-mini-typst border-teal-300 bg-teal-50/20"
            : "formula-mini-mjx border-amber-300 bg-amber-50/20"
          : "formula-mini-idle border-stone-200/80 bg-stone-50/40 hover:border-stone-300",
      ].join(" ")}
    >
      {isFocused ? (
        <div className="formula-mini-header flex items-center justify-between gap-2 border-b border-stone-200/70 bg-stone-50/90 px-2.5 py-1">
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
              onMouseDown={(e) => e.preventDefault()}
              onClick={removeNode}
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] leading-none text-stone-400 transition-colors hover:bg-red-50 hover:text-red-700"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}

      <div
        className={["formula-mini-body relative", isFocused ? "bg-white" : "bg-transparent"].join(
          " ",
        )}
      >
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none m-0 min-h-[38px] w-full overflow-hidden whitespace-pre-wrap break-words px-3 py-2 font-mono text-[12.5px] leading-relaxed text-stone-900"
        >
          <code
            className={`language-${meta.lang} font-mono`}
            dangerouslySetInnerHTML={{
              __html: highlightedHtml || (code ? "" : "\u00a0"),
            }}
          />
        </pre>
        <textarea
          ref={textareaRef}
          value={code}
          rows={1}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          inputMode="text"
          data-gramm="false"
          data-gramm_editor="false"
          data-enable-grammarly="false"
          aria-label={`Código ${meta.label}`}
          placeholder={meta.placeholder}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => commitCode(e.target.value)}
          onKeyDown={handleKeyDown}
          onCopy={(e) => e.stopPropagation()}
          onCut={(e) => e.stopPropagation()}
          onPaste={(e) => e.stopPropagation()}
          className="absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent px-3 py-2 font-mono text-[12.5px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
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
  const [isFocused, setIsFocused] = useState(Boolean(autoFocus));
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
    inputRef.current?.blur();
    setIsFocused(false);
    editor.update(
      () => {
        const node = $getNodeByKey(nodeKey);
        if (!node) return;
        const nextSibling = node.getNextSibling();
        if (nextSibling && nextSibling.getType() !== "formula-inline") {
          nextSibling.selectStart();
        } else {
          const textNode = $createTextNode(" ");
          node.insertAfter(textNode);
          textNode.selectEnd();
        }
      },
      {
        discrete: true,
        onUpdate: () => {
          const rootEl = editor.getRootElement();
          rootEl?.focus();
          editor.focus();
        },
      },
    );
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
        isFocused
          ? isTypst
            ? "formula-mini-typst border-teal-300 bg-teal-50/40"
            : "formula-mini-mjx border-amber-300 bg-amber-50/40"
          : "formula-mini-idle border-stone-200/80 bg-stone-50/60 hover:border-stone-300",
      ].join(" ")}
    >
      <span
        className={[
          "select-none pr-0.5 text-[11px] font-medium transition-opacity",
          isFocused
            ? isTypst
              ? "text-teal-700 opacity-90"
              : "text-amber-700 opacity-90"
            : "text-stone-400 opacity-75",
        ].join(" ")}
      >
        {meta.open}
      </span>

      <span className="relative inline-grid min-w-[2ch] items-center">
        <code
          aria-hidden="true"
          className={`language-${meta.lang} col-start-1 row-start-1 whitespace-pre px-0.5 font-mono text-[12.5px] text-stone-900`}
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
        <input
          ref={inputRef}
          type="text"
          value={code}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          inputMode="text"
          data-gramm="false"
          data-gramm_editor="false"
          data-enable-grammarly="false"
          aria-label={isTypst ? "Fórmula Typst inline" : "Fórmula MathJax inline"}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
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
          "select-none pl-0.5 text-[11px] font-medium transition-opacity",
          isFocused
            ? isTypst
              ? "text-teal-700 opacity-90"
              : "text-amber-700 opacity-90"
            : "text-stone-400 opacity-75",
        ].join(" ")}
      >
        {meta.close}
      </span>
    </span>
  );
}
