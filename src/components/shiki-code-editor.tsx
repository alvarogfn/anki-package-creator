import { useEffect, useMemo, useRef, useState } from "react";

import {
  getActiveAppTheme,
  highlightStandaloneCode,
  observeThemeChange,
  onShikiReady,
} from "lib/syntax-highlight";

interface ShikiCodeEditorProps {
  id?: string;
  lang: "css" | "latex" | "typst";
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  value: string;
}

export function ShikiCodeEditor({
  id,
  lang,
  onChange,
  placeholder,
  rows = 12,
  value,
}: ShikiCodeEditorProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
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
    () => highlightStandaloneCode(value, lang, theme),
    // shikiTick forces re-highlight once Shiki finishes lazy-loading
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, shikiTick, theme, value],
  );

  function handleScroll(event: React.UIEvent<HTMLTextAreaElement>) {
    if (!preRef.current) return;
    preRef.current.scrollTop = event.currentTarget.scrollTop;
    preRef.current.scrollLeft = event.currentTarget.scrollLeft;
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Tab") {
      event.preventDefault();
      const el = event.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = start + 2;
        el.selectionEnd = start + 2;
      });
    }
  }

  return (
    <div
      className="hl-code-editor relative w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-50 transition-colors focus-within:border-teal-500"
      style={{ height: `${rows * 1.6 + 2}rem`, minHeight: "10rem" }}
    >
      <pre
        aria-hidden="true"
        className="pointer-events-none m-0 h-full w-full overflow-hidden whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed text-stone-900"
        ref={preRef}
      >
        <code
          className={`language-${lang} font-mono`}
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      </pre>
      <textarea
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className="absolute inset-0 h-full w-full resize-none overflow-auto border-0 bg-transparent p-4 font-mono text-[13px] leading-relaxed text-transparent caret-stone-900 outline-none placeholder:text-stone-400"
        data-enable-grammarly="false"
        data-gramm="false"
        data-gramm_editor="false"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        onScroll={handleScroll}
        placeholder={placeholder}
        ref={textareaRef}
        spellCheck={false}
        value={value}
      />
    </div>
  );
}
