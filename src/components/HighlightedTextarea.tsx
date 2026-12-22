import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import {
  getActiveAppTheme,
  observeThemeChange,
  onShikiReady,
  renderHighlightedHtml,
} from "../lib/syntaxHighlight";

interface HighlightedTextareaProps {
  id?: string;
  value: string;
  rows?: number;
  placeholder?: string;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onFocus?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
}

export function HighlightedTextarea({
  id,
  value,
  rows = 4,
  placeholder,
  textareaRef,
  onChange,
  onFocus,
}: HighlightedTextareaProps) {
  const preRef = useRef<HTMLPreElement>(null);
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

  const highlightedHtml = useMemo(
    () => renderHighlightedHtml(value, theme),
    // shikiTick forces re-tokenization once Shiki finishes lazy-loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shikiTick, theme, value],
  );

  function handleScroll(event: React.UIEvent<HTMLTextAreaElement>) {
    if (!preRef.current) return;
    preRef.current.scrollTop = event.currentTarget.scrollTop;
    preRef.current.scrollLeft = event.currentTarget.scrollLeft;
  }

  return (
    <div
      style={{ minHeight: `${rows * 1.625 + 1.5}rem` }}
      className="hl-code-editor relative overflow-hidden rounded-xl border border-stone-200 bg-stone-50 transition-colors focus-within:border-stone-400 focus-within:bg-white"
    >
      <pre
        ref={preRef}
        aria-hidden="true"
        className="pointer-events-none m-0 min-h-full w-full overflow-hidden whitespace-pre-wrap break-words p-3 font-mono text-[13px] leading-relaxed text-stone-900"
      >
        <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      </pre>
      <textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onScroll={handleScroll}
        rows={rows}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
        placeholder={placeholder}
        className="absolute inset-0 h-full w-full resize-none border-0 bg-transparent p-3 font-mono text-[13px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
      />
    </div>
  );
}
