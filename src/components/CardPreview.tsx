import { useMemo, useState } from "react";
import { hasMathJax, renderCardHtml } from "../lib/mathjax";
import {
  getNoteTypeLabel,
  isBuiltinNoteType,
  type CardNoteType,
  type CustomNoteType,
} from "../lib/schemas";
import { renderAnkiTemplate } from "../lib/templateRenderer";

interface CardPreviewProps {
  deck: string;
  noteType: CardNoteType;
  customNoteTypes: CustomNoteType[];
  front: string;
  back: string;
  fieldValues?: Record<string, string>;
  tags: string[];
}

type PreviewSide = "front" | "back" | "both";

export function CardPreview({
  deck,
  noteType,
  customNoteTypes,
  front,
  back,
  fieldValues,
  tags,
}: CardPreviewProps) {
  const [side, setSide] = useState<PreviewSide>("both");

  const customDef = useMemo(
    () =>
      isBuiltinNoteType(noteType) ? undefined : customNoteTypes.find((nt) => nt.id === noteType),
    [customNoteTypes, noteType],
  );

  const isCloze = noteType === "cloze" || customDef?.kind === "cloze";

  const { rawFront, rawBack, usesMath } = useMemo(() => {
    if (customDef) {
      const mergedFields: Record<string, string> = {};
      customDef.fields.forEach((fieldName, idx) => {
        mergedFields[fieldName] =
          fieldValues?.[fieldName] ?? (idx === 0 ? front : idx === 1 ? back : "");
      });
      const tpl = customDef.templates[0];
      const qRaw = tpl
        ? renderAnkiTemplate(tpl.questionFormat, mergedFields)
        : (Object.values(mergedFields)[0] ?? "");
      const aRaw = tpl
        ? renderAnkiTemplate(tpl.answerFormat, mergedFields, qRaw)
        : Object.values(mergedFields).slice(1).join("<hr />");
      const anyMath = Object.values(mergedFields).some((v) => hasMathJax(v));
      return { rawFront: qRaw, rawBack: aRaw, usesMath: anyMath };
    }

    return {
      rawFront: front,
      rawBack: back,
      usesMath: hasMathJax(front) || hasMathJax(back),
    };
  }, [back, customDef, fieldValues, front]);

  const frontHtml = useMemo(
    () =>
      renderCardHtml(rawFront || "<p><em>(Frente vazia)</em></p>", {
        clozeMode: isCloze ? "question" : "plain",
      }),
    [isCloze, rawFront],
  );

  const backHtml = useMemo(() => {
    if (noteType === "cloze") {
      const clozeAnswer = renderCardHtml(rawFront || "<p><em>(Texto vazio)</em></p>", {
        clozeMode: "answer",
      });
      const extra = rawBack.trim()
        ? `<hr class="my-4 border-stone-200" />${renderCardHtml(rawBack)}`
        : "";
      return `${clozeAnswer}${extra}`;
    }
    return renderCardHtml(rawBack || "<p><em>(Verso vazio)</em></p>", {
      clozeMode: isCloze ? "answer" : "plain",
    });
  }, [isCloze, noteType, rawBack, rawFront]);

  return (
    <div className="flex flex-col gap-3 md:sticky md:top-20 md:max-h-[calc(100vh-6rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Preview ao vivo
          </h2>
          {usesMath ? (
            <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
              MathJax SVG
            </span>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Lado do card no preview"
          className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
        >
          {(
            [
              ["front", "Frente"],
              ["back", "Verso"],
              ["both", "Ambos"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              id={`preview-tab-${value}`}
              type="button"
              role="tab"
              aria-selected={side === value}
              onClick={() => setSide(value)}
              className={[
                "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                side === value
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <article className="flex flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <span className="text-xs font-medium text-stone-500">{deck || "Sem baralho"}</span>
          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
            {getNoteTypeLabel(noteType, customNoteTypes)}
          </span>
        </header>

        {side === "front" || side === "both" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              {isCloze ? "Pergunta (Omissão)" : "Frente"}
            </span>
            <div
              className="card-preview-content text-[15px] leading-relaxed text-stone-900"
              dangerouslySetInnerHTML={{ __html: frontHtml }}
            />
          </div>
        ) : null}

        {side === "both" ? <hr className="m-0 border-stone-200" /> : null}

        {side === "back" || side === "both" ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
              {noteType === "cloze" ? "Resposta + Extra" : "Verso"}
            </span>
            <div
              className="card-preview-content text-[15px] leading-relaxed text-stone-900"
              dangerouslySetInnerHTML={{ __html: backHtml }}
            />
          </div>
        ) : null}

        {tags.length > 0 ? (
          <footer className="mt-auto flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-stone-600"
              >
                #{tag}
              </span>
            ))}
          </footer>
        ) : null}
      </article>
    </div>
  );
}
