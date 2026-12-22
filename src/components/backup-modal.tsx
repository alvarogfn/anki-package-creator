import { useRef, useState } from "react";

import { Modal } from "components/modal";
import { downloadBackupJson, parseBackupFile } from "lib/backup";
import { type BackupPayload, type WorkspaceData } from "lib/schemas";

interface BackupModalProps {
  onBackupExported: (exportedAt: string) => void;
  onClearAll: () => void;
  onOpenChange: (open: boolean) => void;
  onResetSamples: () => void;
  onRestoreBackup: (payload: BackupPayload, mode: "merge" | "replace") => void;
  open: boolean;
  workspace: WorkspaceData;
}

function formatDate(iso: null | string): string {
  if (!iso) return "Nunca realizado";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BackupModal({
  onBackupExported,
  onClearAll,
  onOpenChange,
  onResetSamples,
  onRestoreBackup,
  open,
  workspace,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [feedback, setFeedback] = useState<{ message: string; type: "error" | "ok" } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  function handleExport() {
    const exportedAt = downloadBackupJson(workspace);
    onBackupExported(exportedAt);
    setFeedback({
      message: "Backup JSON exportado e validado com Zod.",
      type: "ok",
    });
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const payload = await parseBackupFile(file);
      onRestoreBackup(payload, importMode);
      setFeedback({
        message: `Backup restaurado (${payload.data.cards.length} card(s), modo ${
          importMode === "merge" ? "mesclar" : "substituir"
        }).`,
        type: "ok",
      });
    } catch (err) {
      setFeedback({
        message: err instanceof Error ? err.message : "Falha ao ler arquivo de backup.",
        type: "error",
      });
    } finally {
      event.target.value = "";
    }
  }

  return (
    <Modal
      description="Seus cards ficam salvos automaticamente no navegador (IndexedDB via localforage) e são validados com Zod."
      onOpenChange={(next) => {
        setConfirmClear(false);
        setFeedback(null);
        onOpenChange(next);
      }}
      open={open}
      size="md"
      title="Segurança dos dados & Backup"
    >
      <div className="flex flex-col gap-5">
        <dl className="m-0 grid grid-cols-3 gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-center">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-500">
              Cards
            </dt>
            <dd className="m-0 mt-1 font-mono text-lg font-semibold text-stone-900">
              {workspace.cards.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-500">
              Revisões
            </dt>
            <dd className="m-0 mt-1 font-mono text-lg font-semibold text-stone-900">
              {workspace.history.length}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-500">
              Último backup
            </dt>
            <dd className="m-0 mt-1 text-xs font-medium text-stone-700">
              {formatDate(workspace.settings.lastBackupAt)}
            </dd>
          </div>
        </dl>

        {feedback ? (
          <div
            className={[
              "rounded-lg border px-3.5 py-2.5 text-sm",
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900",
            ].join(" ")}
            role="status"
          >
            {feedback.message}
          </div>
        ) : null}

        <section className="flex flex-col gap-2.5 rounded-xl border border-stone-200 p-4">
          <h3 className="m-0 text-sm font-semibold text-stone-900">Exportar backup (.json)</h3>
          <p className="m-0 text-xs leading-relaxed text-stone-600">
            Baixa uma cópia completa dos cards, histórico de alterações e configurações do pacote.
          </p>
          <div>
            <button
              className="btn-primary"
              id="btn-export-backup"
              onClick={handleExport}
              type="button"
            >
              Baixar backup JSON
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-stone-200 p-4">
          <h3 className="m-0 text-sm font-semibold text-stone-900">Importar / Restaurar backup</h3>
          <div className="flex flex-wrap items-center gap-4 text-xs text-stone-700">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                checked={importMode === "merge"}
                name="backup-mode"
                onChange={() => setImportMode("merge")}
                type="radio"
              />
              <span>Mesclar com cards atuais</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                checked={importMode === "replace"}
                name="backup-mode"
                onChange={() => setImportMode("replace")}
                type="radio"
              />
              <span>Substituir tudo</span>
            </label>
          </div>
          <input
            accept="application/json,.json"
            className="hidden"
            onChange={handleFileChange}
            ref={fileInputRef}
            type="file"
          />
          <div>
            <button
              className="btn-secondary"
              id="btn-import-backup"
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              Selecionar arquivo JSON
            </button>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            onClick={() => {
              onResetSamples();
              setFeedback({ message: "Cards de exemplo restaurados.", type: "ok" });
            }}
            type="button"
          >
            Restaurar exemplos
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-red-700">Tem certeza?</span>
              <button
                className="btn-danger px-3 py-1.5 text-xs"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setFeedback({ message: "Todos os dados locais foram limpos.", type: "ok" });
                }}
                type="button"
              >
                Confirmar limpeza
              </button>
              <button
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={() => setConfirmClear(false)}
                type="button"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              className="btn-danger px-3 py-1.5 text-xs"
              onClick={() => setConfirmClear(true)}
              type="button"
            >
              Limpar dados locais
            </button>
          )}
        </section>
      </div>
    </Modal>
  );
}
