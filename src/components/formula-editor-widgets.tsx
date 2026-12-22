import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $createParagraphNode, $createTextNode, $getNodeByKey, type NodeKey } from "lexical";

import {
  getActiveAppTheme,
  highlightStandaloneCode,
  observeThemeChange,
  onShikiReady,
} from "lib/syntax-highlight";

export type FormulaBlockKind = "mjx-block" | "typst-doc" | "typst-math-block";
export type FormulaInlineKind = "mjx-inline" | "typst-inline";

const BLOCK_META: Record<
  FormulaBlockKind,
  { accent: string; delims: string; label: string; lang: "latex" | "typst"; placeholder: string }
> = {
  "mjx-block": {
    accent: "mjx",
    delims: "\\[ \\]",
    label: "MathJax",
    lang: "latex",
    placeholder: "\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}",
  },
  "typst-doc": {
    label: "Typst Doc",
    delims: "$$ $$",
    lang: "typst",
    placeholder: "#cetz.canvas({\n  import cetz.draw: *\n  ...\n})",
    accent: "typst",
  },
  "typst-math-block": {
    label: "Typst Math",
    delims: "$ $",
    lang: "typst",
    placeholder: "integral_0^1 x^2 dif x = 1/3",
    accent: "typst",
  },
};

const INLINE_META: Record<
  FormulaInlineKind,
  { accent: "mjx" | "typst"; close: string; lang: "latex" | "typst"; open: string }
> = {
  "mjx-inline": { accent: "mjx", close: "\\)", lang: "latex", open: "\\(" },
  "typst-inline": { accent: "typst", close: "$", lang: "typst", open: "$" },
};

function useShikiThemeState() {
  const [shikiTick, setShikiTick] = useState(0);
  const [theme, setTheme] = useState<"dark" | "light">(getActiveAppTheme);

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
  autoFocus,
  initialCode,
  kind,
  nodeKey,
}: {
  autoFocus?: boolean;
  initialCode: string;
  kind: FormulaBlockKind;
  nodeKey: NodeKey;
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
      aria-label={`${meta.label} (${meta.delims})`}
      className={[
        "formula-mini-block my-1.5 overflow-hidden rounded-lg border transition-colors",
        isFocused
          ? isTypst
            ? "formula-mini-typst border-teal-300 bg-teal-50/20"
            : "formula-mini-mjx border-amber-300 bg-amber-50/20"
          : "formula-mini-idle border-stone-200/80 bg-stone-50/40 hover:border-stone-300",
      ].join(" ")}
      contentEditable={false}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocused(false);
        }
      }}
      onMouseDown={(e) => e.stopPropagation()}
      role="group"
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
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] leading-none text-stone-400 transition-colors hover:bg-red-50 hover:text-red-700"
              onClick={removeNode}
              onMouseDown={(e) => e.preventDefault()}
              title="Remover bloco"
              type="button"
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
          aria-hidden="true"
          className="pointer-events-none m-0 min-h-[38px] w-full overflow-hidden whitespace-pre-wrap break-words px-3 py-2 font-mono text-[12.5px] leading-relaxed text-stone-900"
          ref={preRef}
        >
          <code
            className={`language-${meta.lang} font-mono`}
            dangerouslySetInnerHTML={{
              __html: highlightedHtml || (code ? "" : "\u00a0"),
            }}
          />
        </pre>
        <textarea
          aria-label={`Código ${meta.label}`}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="absolute inset-0 h-full w-full resize-none overflow-hidden border-0 bg-transparent px-3 py-2 font-mono text-[12.5px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
          data-enable-grammarly="false"
          data-gramm="false"
          data-gramm_editor="false"
          inputMode="text"
          onChange={(e) => commitCode(e.target.value)}
          onCopy={(e) => e.stopPropagation()}
          onCut={(e) => e.stopPropagation()}
          onFocus={() => setIsFocused(true)}
          onKeyDown={handleKeyDown}
          onPaste={(e) => e.stopPropagation()}
          placeholder={meta.placeholder}
          ref={textareaRef}
          rows={1}
          spellCheck={false}
          value={code}
        />
      </div>
    </div>
  );
}

export function FormulaInlineWidget({
  autoFocus,
  initialCode,
  kind,
  nodeKey,
}: {
  autoFocus?: boolean;
  initialCode: string;
  kind: FormulaInlineKind;
  nodeKey: NodeKey;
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
      className={[
        "formula-inline-pill mx-0.5 inline-flex max-w-full items-center rounded-md border px-1 py-0 align-baseline font-mono text-[12.5px] leading-snug transition-colors",
        isFocused
          ? isTypst
            ? "formula-mini-typst border-teal-300 bg-teal-50/40"
            : "formula-mini-mjx border-amber-300 bg-amber-50/40"
          : "formula-mini-idle border-stone-200/80 bg-stone-50/60 hover:border-stone-300",
      ].join(" ")}
      contentEditable={false}
      onMouseDown={(e) => e.stopPropagation()}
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
          aria-label={isTypst ? "Fórmula Typst inline" : "Fórmula MathJax inline"}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="col-start-1 row-start-1 w-full min-w-0 border-0 bg-transparent px-0.5 font-mono text-[12.5px] text-transparent caret-stone-900 outline-none"
          data-enable-grammarly="false"
          data-gramm="false"
          data-gramm_editor="false"
          inputMode="text"
          onBlur={() => setIsFocused(false)}
          onChange={(e) => commitCode(e.target.value)}
          onCopy={(e) => e.stopPropagation()}
          onCut={(e) => e.stopPropagation()}
          onFocus={() => setIsFocused(true)}
          onKeyDown={handleKeyDown}
          onPaste={(e) => e.stopPropagation()}
          ref={inputRef}
          spellCheck={false}
          type="text"
          value={code}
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
