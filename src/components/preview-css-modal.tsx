import { useEffect, useState } from "react";

import { Modal } from "components/modal";
import { ShikiCodeEditor } from "components/shiki-code-editor";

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

const PREVIEW_SELECTORS = [
  {
    selector: ".card",
    desc: "Container geral do card (mapeado para .card-preview-content)",
  },
  {
    selector: ".card-preview-content",
    desc: "Área direta do conteúdo renderizado no preview",
  },
  {
    selector: ".mjx-block",
    desc: "Bloco de equação MathJax (\\[ ... \\])",
  },
  {
    selector: ".mjx-inline",
    desc: "Equação MathJax inline (\\( ... \\))",
  },
  {
    selector: ".mjx-error",
    desc: "Aviso exibido quando há erro de sintaxe LaTeX",
  },
  {
    selector: ".typst-block",
    desc: "Bloco matemático ($ ... $) ou documento Typst ($$ ... $$)",
  },
  {
    selector: ".typst-inline",
    desc: "Fórmula Typst inline ($math$)",
  },
  {
    selector: ".cloze-blank",
    desc: "Omissão [...] ou [dica] no modo Omissão",
  },
  {
    selector: ".cloze-answer",
    desc: "Resposta revelada no modo Resposta",
  },
  {
    selector: "img, video",
    desc: "Imagens, GIFs e vídeos inseridos via [[media:...]]",
  },
] as const;

export function PreviewCssModal({
  open,
  onOpenChange,
  previewCss,
  onSaveCss,
}: PreviewCssModalProps) {
  const [draft, setDraft] = useState(previewCss);
  const [copiedSelector, setCopiedSelector] = useState<string | null>(null);
  const isDirty = draft !== previewCss;

  useEffect(() => {
    if (!open || !isDirty) return;
    const timer = window.setTimeout(() => {
      onSaveCss(draft);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, isDirty, onSaveCss, open]);

  async function handleCopySelector(selector: string) {
    try {
      await navigator.clipboard.writeText(selector);
      setCopiedSelector(selector);
      window.setTimeout(() => setCopiedSelector(null), 1500);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  }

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
            rows={10}
            placeholder={EXAMPLE_PLACEHOLDER}
            onChange={setDraft}
          />
        </div>

        <section
          aria-label="Classes e seletores disponíveis no preview"
          className="flex flex-col gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="m-0 text-xs font-semibold uppercase tracking-wide text-stone-600">
              Classes e seletores especiais
            </h3>
            <span className="text-[11px] text-stone-400">Clique para copiar</span>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            {PREVIEW_SELECTORS.map((item) => (
              <button
                key={item.selector}
                type="button"
                onClick={() => void handleCopySelector(item.selector)}
                className="flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:border-stone-300 hover:bg-stone-100"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <code className="font-mono text-[11px] font-semibold text-teal-800">
                    {item.selector}
                  </code>
                  {copiedSelector === item.selector ? (
                    <span className="text-[10px] font-medium text-emerald-700">Copiado!</span>
                  ) : null}
                </span>
                <span className="text-[11px] leading-snug text-stone-500">{item.desc}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
          <strong>Escopo isolado:</strong> os estilos são aplicados apenas dentro do preview (
          <code className="font-mono text-[11px]">.card</code> é mapeado automaticamente), sem
          alterar a interface do editor nem poluir o HTML exportado no <code>.apkg</code>.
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
