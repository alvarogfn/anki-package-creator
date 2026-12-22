import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { ShikiCodeEditor } from "./ShikiCodeEditor";

interface PreviewCssModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewCss: string;
  onSaveCss: (nextCss: string) => void;
}

const EXAMPLE_PLACEHOLDER = `/* Exemplo de CSS do seu tipo de nota Anki */
.card {
  font-family: Georgia, serif;
  font-size: 18px;
  line-height: 1.6;
}

.destaque {
  color: #0f766e;
  font-weight: 600;
}`;

export function PreviewCssModal({
  open,
  onOpenChange,
  previewCss,
  onSaveCss,
}: PreviewCssModalProps) {
  const [draft, setDraft] = useState(previewCss);
  const isDirty = draft !== previewCss;

  useEffect(() => {
    if (!open || !isDirty) return;
    const timer = window.setTimeout(() => {
      onSaveCss(draft);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, isDirty, onSaveCss, open]);

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(previewCss);
        } else if (isDirty) {
          onSaveCss(draft);
        }
        onOpenChange(next);
      }}
      title="Estilos CSS do preview"
      description="Cole estilos CSS do seu tipo de card (ou de arquivos de collection.media) para simular exatamente como o card será exibido no Anki."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="preview-css-editor"
              className="text-xs font-semibold uppercase tracking-wide text-stone-500"
            >
              CSS aplicado ao preview
            </label>
            <span
              className={[
                "rounded px-2 py-0.5 text-[11px] font-medium",
                isDirty ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600",
              ].join(" ")}
            >
              {isDirty ? "Salvando automaticamente…" : "Salvo no IndexedDB"}
            </span>
          </div>

          <ShikiCodeEditor
            id="preview-css-editor"
            value={draft}
            lang="css"
            rows={12}
            placeholder={EXAMPLE_PLACEHOLDER}
            onChange={setDraft}
          />
        </div>

        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
          <strong>Escopo isolado:</strong> os estilos aqui são aplicados apenas dentro da área de
          preview do card (seletores <code className="font-mono text-[11px]">.card</code> são
          mapeados automaticamente), sem alterar a interface do editor. Eles não poluem o HTML
          exportado no <code>.apkg</code>.
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
          <button
            type="button"
            disabled={!draft}
            onClick={() => {
              setDraft("");
              onSaveCss("");
            }}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Limpar CSS
          </button>

          <button
            type="button"
            onClick={() => {
              if (isDirty) {
                onSaveCss(draft);
              }
              onOpenChange(false);
            }}
            className="btn-primary px-4 py-1.5 text-xs"
          >
            Concluir
          </button>
        </div>
      </div>
    </Modal>
  );
}
