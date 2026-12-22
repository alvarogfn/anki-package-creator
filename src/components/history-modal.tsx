import { useMemo, useState } from "react";

import { Modal } from "components/modal";
import {
  getNoteTypeLabel,
  REVISION_ACTION_LABELS,
  type CardRevision,
  type CustomNoteType,
} from "lib/schemas";

interface HistoryModalProps {
  customNoteTypes: CustomNoteType[];
  history: CardRevision[];
  onOpenChange: (open: boolean) => void;
  onRestore: (revision: CardRevision) => void;
  open: boolean;
  selectedCardId: string | null;
}

function stripPreviewText(html: string): string {
  return (
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "(vazio)"
  );
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function HistoryModal({
  customNoteTypes,
  history,
  onOpenChange,
  onRestore,
  open,
  selectedCardId,
}: HistoryModalProps) {
  const [scope, setScope] = useState<"all" | "selected">(selectedCardId ? "selected" : "all");

  const entries = useMemo(() => {
    const filtered =
      scope === "selected" && selectedCardId
        ? history.filter((item) => item.cardId === selectedCardId)
        : history;
    return [...filtered].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [history, scope, selectedCardId]);

  return (
    <Modal
      description="Versões salvas localmente no IndexedDB. Restaure qualquer estado anterior com um clique."
      onOpenChange={onOpenChange}
      open={open}
      size="lg"
      title="Histórico de cards"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5">
            <button
              className={[
                "cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                scope === "selected" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600",
              ].join(" ")}
              disabled={!selectedCardId}
              onClick={() => setScope("selected")}
              type="button"
            >
              Card atual
            </button>
            <button
              className={[
                "cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors",
                scope === "all" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600",
              ].join(" ")}
              onClick={() => setScope("all")}
              type="button"
            >
              Todos ({history.length})
            </button>
          </div>
          <span className="text-xs text-stone-500">{entries.length} registro(s)</span>
        </div>

        {entries.length === 0 ? (
          <p className="m-0 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-stone-500">
            Nenhuma alteração registrada ainda para este filtro.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {entries.map((entry) => (
              <li
                className="flex flex-col gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-4"
                key={entry.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-stone-50">
                      {REVISION_ACTION_LABELS[entry.action]}
                    </span>
                    <span className="text-xs font-medium text-stone-700">
                      {entry.snapshot.deck}
                    </span>
                    <span className="rounded bg-stone-200/70 px-1.5 py-0.5 text-[11px] text-stone-600">
                      {getNoteTypeLabel(entry.snapshot.noteType, customNoteTypes)}
                    </span>
                  </div>
                  <time className="font-mono text-[11px] text-stone-500" dateTime={entry.timestamp}>
                    {formatDateTime(entry.timestamp)}
                  </time>
                </div>

                <div className="grid gap-2 text-xs text-stone-700 sm:grid-cols-2">
                  <div className="rounded-lg border border-stone-200 bg-white p-2.5">
                    <span className="mb-1 block font-semibold uppercase tracking-wide text-stone-400">
                      Frente
                    </span>
                    <p className="m-0 line-clamp-2">{stripPreviewText(entry.snapshot.front)}</p>
                  </div>
                  <div className="rounded-lg border border-stone-200 bg-white p-2.5">
                    <span className="mb-1 block font-semibold uppercase tracking-wide text-stone-400">
                      Verso
                    </span>
                    <p className="m-0 line-clamp-2">{stripPreviewText(entry.snapshot.back)}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-stone-400">
                    id: {entry.cardId.slice(0, 12)}
                  </span>
                  <button
                    className="btn-secondary px-3 py-1.5 text-xs"
                    onClick={() => {
                      onRestore(entry);
                      onOpenChange(false);
                    }}
                    type="button"
                  >
                    Restaurar versão
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
