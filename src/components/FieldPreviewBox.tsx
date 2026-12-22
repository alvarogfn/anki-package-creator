import { useMemo, useState } from "react";
import { hasMathJax, renderCardHtml } from "../lib/mathjax";

interface FieldPreviewBoxProps {
  label: string;
  content: string;
  isCloze?: boolean;
}

export function FieldPreviewBox({ label, content, isCloze = false }: FieldPreviewBoxProps) {
  const [clozeView, setClozeView] = useState<"question" | "answer">("question");

  const html = useMemo(
    () =>
      renderCardHtml(content || "<p><em>(vazio)</em></p>", {
        clozeMode: isCloze ? clozeView : "plain",
      }),
    [clozeView, content, isCloze],
  );

  const usesMath = hasMathJax(content);

  return (
    <div className="rounded-xl border border-stone-200/90 bg-stone-50/70 px-4 py-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            Preview — {label}
          </span>
          {usesMath ? (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800">
              MathJax
            </span>
          ) : null}
        </div>

        {isCloze ? (
          <div className="inline-flex rounded-md border border-stone-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setClozeView("question")}
              className={[
                "cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium transition-colors",
                clozeView === "question"
                  ? "bg-stone-900 text-stone-50"
                  : "text-stone-600 hover:text-stone-900",
              ].join(" ")}
            >
              Omissão
            </button>
            <button
              type="button"
              onClick={() => setClozeView("answer")}
              className={[
                "cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium transition-colors",
                clozeView === "answer"
                  ? "bg-stone-900 text-stone-50"
                  : "text-stone-600 hover:text-stone-900",
              ].join(" ")}
            >
              Resposta
            </button>
          </div>
        ) : null}
      </div>

      <div
        className="card-preview-content text-[15px] leading-relaxed text-stone-900"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
