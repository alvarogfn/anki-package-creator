import { useMemo, useRef, type RefObject } from "react";
import { renderHighlightedHtml } from "../lib/syntaxHighlight";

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

  const highlightedHtml = useMemo(() => renderHighlightedHtml(value), [value]);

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
        dangerouslySetInnerHTML={{ __html: highlightedHtml }}
      />
      <textarea
        ref={textareaRef}
        id={id}
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onScroll={handleScroll}
        rows={rows}
        spellCheck={false}
        placeholder={placeholder}
        className="absolute inset-0 h-full w-full resize-none border-0 bg-transparent p-3 font-mono text-[13px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
      />
    </div>
  );
}
