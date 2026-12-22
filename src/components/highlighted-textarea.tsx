import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import {
  getActiveAppTheme,
  observeThemeChange,
  onShikiReady,
  renderHighlightedHtml,
} from "lib/syntax-highlight";

interface HighlightedTextareaProps {
  id?: string;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onFocus?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  value: string;
}

export function HighlightedTextarea({
  id,
  onChange,
  onFocus,
  placeholder,
  rows = 4,
  textareaRef,
  value,
}: HighlightedTextareaProps) {
  const preRef = useRef<HTMLPreElement>(null);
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
      className="hl-code-editor relative overflow-hidden rounded-xl border border-stone-200 bg-stone-50 transition-colors focus-within:border-stone-400 focus-within:bg-white"
      style={{ minHeight: `${rows * 1.625 + 1.5}rem` }}
    >
      <pre
        aria-hidden="true"
        className="pointer-events-none m-0 min-h-full w-full overflow-hidden whitespace-pre-wrap break-words p-3 font-mono text-[13px] leading-relaxed text-stone-900"
        ref={preRef}
      >
        <code dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
      </pre>
      <textarea
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className="absolute inset-0 h-full w-full resize-none border-0 bg-transparent p-3 font-mono text-[13px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
        data-enable-grammarly="false"
        data-gramm="false"
        data-gramm_editor="false"
        id={id}
        onChange={onChange}
        onFocus={onFocus}
        onScroll={handleScroll}
        placeholder={placeholder}
        ref={textareaRef}
        rows={rows}
        spellCheck={false}
        value={value}
      />
    </div>
  );
}
