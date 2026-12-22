import { useEffect, useState } from "react";

import { Modal } from "components/modal";
import { ShikiCodeEditor } from "components/shiki-code-editor";
import { DEFAULT_TYPST_HEADER } from "lib/schemas";

interface TypstConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typstHeader: string;
  onSaveHeader: (nextHeader: string) => void;
}

export function TypstConfigModal({
  open,
  onOpenChange,
  typstHeader,
  onSaveHeader,
}: TypstConfigModalProps) {
  const [draft, setDraft] = useState(typstHeader);
  const isDirty = draft !== typstHeader;

  useEffect(() => {
    if (!open || !isDirty) return;
    const timer = window.setTimeout(() => {
      onSaveHeader(draft);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, isDirty, onSaveHeader, open]);

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(typstHeader);
        } else if (isDirty) {
          onSaveHeader(draft);
        }
        onOpenChange(next);
      }}
      title="Configurar cabeçalho Typst"
      description="Este preâmbulo é adicionado antes de cada documento Typst ($$ ... $$) e fórmula inline. Já inclui lilaq, cetz e cetz-plot."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="typst-header-editor"
              className="text-xs font-semibold uppercase tracking-wide text-stone-500"
            >
              Cabeçalho / Preâmbulo Typst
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
            id="typst-header-editor"
            value={draft}
            lang="typst"
            rows={12}
            onChange={setDraft}
          />
        </div>

        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
          <strong>Dica:</strong> use{" "}
          <code className="rounded bg-stone-200/80 px-1 font-mono text-[11px]">$math$</code> para
          fórmulas inline,{" "}
          <code className="rounded bg-stone-200/80 px-1 font-mono text-[11px]">$ math $</code> para
          blocos matemáticos e{" "}
          <code className="rounded bg-stone-200/80 px-1 font-mono text-[11px]">$$ ... $$</code> para
          um <strong>documento Typst completo</strong> (gráficos com{" "}
          <code className="font-mono text-[11px]">lq</code>, desenhos com{" "}
          <code className="font-mono text-[11px]">cetz</code>, tabelas, etc.).
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-3">
          <button
            type="button"
            onClick={() => {
              setDraft(DEFAULT_TYPST_HEADER);
              onSaveHeader(DEFAULT_TYPST_HEADER);
            }}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Restaurar padrão
          </button>

          <button
            type="button"
            onClick={() => {
              if (isDirty) {
                onSaveHeader(draft);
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
