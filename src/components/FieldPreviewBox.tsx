import { useEffect, useMemo, useState } from "react";

import { hasMathJax, renderCardHtml } from "../lib/mathjax";
import {
  extractReferencedMediaFilenames,
  replaceMediaTokensWithPreviewUrls,
} from "../lib/mediaStorage";
import { type MediaAsset } from "../lib/schemas";
import { hasTypst, renderTypstTokensToSvg } from "../lib/typst";

interface FieldPreviewBoxProps {
  label: string;
  content: string;
  isCloze?: boolean;
  typstEnabled?: boolean;
  typstHeader?: string;
  media?: MediaAsset[];
}

export function FieldPreviewBox({
  label,
  content,
  isCloze = false,
  typstEnabled = false,
  typstHeader,
  media = [],
}: FieldPreviewBoxProps) {
  const [clozeView, setClozeView] = useState<"question" | "answer">("question");
  const [asyncResult, setAsyncResult] = useState<{ key: string; html: string } | null>(null);

  const usesMath = hasMathJax(content, { disableDollarMath: typstEnabled });
  const usesTypst = typstEnabled && hasTypst(content);
  const usesMedia = extractReferencedMediaFilenames(content).length > 0;

  const baseHtml = useMemo(
    () =>
      renderCardHtml(content || "<p><em>(vazio)</em></p>", {
        clozeMode: isCloze ? clozeView : "plain",
        disableDollarMath: typstEnabled,
      }),
    [clozeView, content, isCloze, typstEnabled],
  );

  const mediaSignature = useMemo(
    () => media.map((m) => `${m.id}:${m.filename}`).join("|"),
    [media],
  );

  const needsAsync = usesTypst || usesMedia;
  const renderKey = `${typstEnabled ? "1" : "0"}:${isCloze ? clozeView : "plain"}:${typstHeader?.length ?? 0}:${mediaSignature}:${baseHtml}`;

  useEffect(() => {
    if (!needsAsync) {
      return;
    }

    let cancelled = false;
    (async () => {
      let current = baseHtml;
      if (usesMedia) {
        current = await replaceMediaTokensWithPreviewUrls(current, media);
      }
      if (usesTypst) {
        current = await renderTypstTokensToSvg(current, {
          typstHeader,
          clozeMode: isCloze ? clozeView : "plain",
        });
      }
      if (!cancelled) {
        setAsyncResult({ key: renderKey, html: current });
      }
    })().catch(() => {
      if (!cancelled) {
        setAsyncResult({ key: renderKey, html: baseHtml });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    baseHtml,
    clozeView,
    isCloze,
    media,
    needsAsync,
    renderKey,
    typstHeader,
    usesMedia,
    usesTypst,
  ]);

  const finalHtml = needsAsync && asyncResult?.key === renderKey ? asyncResult.html : baseHtml;
  const isCompilingTypst = usesTypst && asyncResult?.key !== renderKey;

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
          {usesTypst ? (
            <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-800">
              {isCompilingTypst ? "Typst compilando…" : "Typst SVG"}
            </span>
          ) : null}
          {usesMedia ? (
            <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-700">
              Mídia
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
        dangerouslySetInnerHTML={{ __html: finalHtml }}
      />
    </div>
  );
}
