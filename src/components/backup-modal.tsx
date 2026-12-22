import { useRef, useState } from "react";

import { Modal } from "components/modal";
import { downloadBackupJson, parseBackupFile } from "lib/backup";
import { type BackupPayload, type WorkspaceData } from "lib/schemas";

interface BackupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: WorkspaceData;
  onBackupExported: (exportedAt: string) => void;
  onRestoreBackup: (payload: BackupPayload, mode: "replace" | "merge") => void;
  onResetSamples: () => void;
  onClearAll: () => void;
}

function formatDate(iso: string | null): string {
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
  open,
  onOpenChange,
  workspace,
  onBackupExported,
  onRestoreBackup,
  onResetSamples,
  onClearAll,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; message: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  function handleExport() {
    const exportedAt = downloadBackupJson(workspace);
    onBackupExported(exportedAt);
    setFeedback({
      type: "ok",
      message: "Backup JSON exportado e validado com Zod.",
    });
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const payload = await parseBackupFile(file);
      onRestoreBackup(payload, importMode);
      setFeedback({
        type: "ok",
        message: `Backup restaurado (${payload.data.cards.length} card(s), modo ${
          importMode === "merge" ? "mesclar" : "substituir"
        }).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Falha ao ler arquivo de backup.",
      });
    } finally {
      event.target.value = "";
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        setConfirmClear(false);
        setFeedback(null);
        onOpenChange(next);
      }}
      title="Segurança dos dados & Backup"
      description="Seus cards ficam salvos automaticamente no navegador (IndexedDB via localforage) e são validados com Zod."
      size="md"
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
            role="status"
            className={[
              "rounded-lg border px-3.5 py-2.5 text-sm",
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900",
            ].join(" ")}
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
              id="btn-export-backup"
              type="button"
              onClick={handleExport}
              className="btn-primary"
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
                type="radio"
                name="backup-mode"
                checked={importMode === "merge"}
                onChange={() => setImportMode("merge")}
              />
              <span>Mesclar com cards atuais</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="radio"
                name="backup-mode"
                checked={importMode === "replace"}
                onChange={() => setImportMode("replace")}
              />
              <span>Substituir tudo</span>
            </label>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
          <div>
            <button
              id="btn-import-backup"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary"
            >
              Selecionar arquivo JSON
            </button>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
          <button
            type="button"
            onClick={() => {
              onResetSamples();
              setFeedback({ type: "ok", message: "Cards de exemplo restaurados." });
            }}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Restaurar exemplos
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-red-700">Tem certeza?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setFeedback({ type: "ok", message: "Todos os dados locais foram limpos." });
                }}
                className="btn-danger px-3 py-1.5 text-xs"
              >
                Confirmar limpeza
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="btn-danger px-3 py-1.5 text-xs"
            >
              Limpar dados locais
            </button>
          )}
        </section>
      </div>
    </Modal>
  );
}
