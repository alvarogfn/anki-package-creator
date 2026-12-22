import { useRef, useState } from "react";

import { Modal } from "components/modal";
import { importNoteTypesFromFile } from "lib/notetype-import";
import { type CustomNoteType } from "lib/schemas";

interface NoteTypesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  noteTypes: CustomNoteType[];
  onAddNoteTypes: (newTypes: CustomNoteType[]) => void;
  onDeleteNoteType: (id: string) => void;
}

type ModalTab = "manage" | "import";

const SOURCE_LABELS: Record<CustomNoteType["source"], string> = {
  custom: "Manual",
  apkg: ".apkg",
  colpkg: ".colpkg",
  txt: ".txt",
};

export function NoteTypesModal({
  open,
  onOpenChange,
  noteTypes,
  onAddNoteTypes,
  onDeleteNoteType,
}: NoteTypesModalProps) {
  const [tab, setTab] = useState<ModalTab>(noteTypes.length === 0 ? "import" : "manage");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; message: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingImports, setPendingImports] = useState<CustomNoteType[]>([]);
  const [selectedImportIds, setSelectedImportIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setFeedback(null);
    setIsImporting(true);
    try {
      const extracted = await importNoteTypesFromFile(file);
      setPendingImports(extracted);
      setSelectedImportIds(new Set(extracted.map((nt) => nt.id)));
      setFeedback({
        type: "ok",
        message: `${extracted.length} tipo(s) encontrado(s) em "${file.name}". Selecione os que deseja adicionar.`,
      });
    } catch (err) {
      setPendingImports([]);
      setSelectedImportIds(new Set());
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Erro ao importar arquivo.",
      });
    } finally {
      setIsImporting(false);
      event.target.value = "";
    }
  }

  function toggleImportSelection(id: string) {
    setSelectedImportIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleConfirmImport() {
    const chosen = pendingImports.filter((nt) => selectedImportIds.has(nt.id));
    if (chosen.length === 0) {
      setFeedback({ type: "error", message: "Selecione ao menos um tipo de nota para importar." });
      return;
    }

    onAddNoteTypes(chosen);
    setPendingImports([]);
    setSelectedImportIds(new Set());
    setTab("manage");
    setFeedback({
      type: "ok",
      message: `${chosen.length} tipo(s) de nota importado(s) para o workspace.`,
    });
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        setFeedback(null);
        if (next && noteTypes.length === 0) {
          setTab("import");
        }
        onOpenChange(next);
      }}
      title="Tipos de nota (Card Types)"
      description="Importe e gerencie seus tipos de cards a partir de arquivos .colpkg ou .apkg do Anki."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Ações de tipos de nota"
          className="inline-flex w-fit rounded-lg border border-stone-200 bg-stone-100 p-0.5"
        >
          {(
            [
              ["manage", `Meus tipos (${noteTypes.length})`],
              ["import", "Importar .colpkg / .apkg"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              id={`notetype-tab-${value}`}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => {
                setFeedback(null);
                setTab(value);
              }}
              className={[
                "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                tab === value
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>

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

        {tab === "manage" ? (
          <div className="flex flex-col gap-3">
            {noteTypes.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center">
                <p className="m-0 text-sm text-stone-600">
                  Nenhum tipo importado ainda. Envie um arquivo <code>.colpkg</code> ou{" "}
                  <code>.apkg</code> para começar.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("import")}
                  className="btn-primary px-4 py-2 text-xs"
                >
                  Importar .colpkg / .apkg
                </button>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {noteTypes.map((nt) => (
                  <li
                    key={nt.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 p-4"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-stone-900">{nt.name}</span>
                        <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-stone-700">
                          {SOURCE_LABELS[nt.source]}
                        </span>
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          {nt.kind === "cloze" ? "Cloze" : "Normal"}
                        </span>
                        {nt.ankiId ? (
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-800">
                            ID: {nt.ankiId}
                          </span>
                        ) : null}
                      </div>
                      <p className="m-0 text-xs text-stone-600">
                        Campos:{" "}
                        <span className="font-mono text-stone-800">{nt.fields.join(", ")}</span>
                      </p>
                      <p className="m-0 text-xs text-stone-500">
                        {nt.templates.length} template(s):{" "}
                        {nt.templates.map((t) => t.name).join(", ")}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteNoteType(nt.id)}
                      className="btn-danger px-2.5 py-1 text-xs"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "import" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-5 text-center">
              <p className="m-0 text-sm font-medium text-stone-800">
                Selecione um arquivo <code>.colpkg</code> ou <code>.apkg</code> do Anki
              </p>
              <p className="m-0 text-xs text-stone-500">
                Envie um exemplo do seu baralho para carregar seus tipos de cards, campos e
                templates.
              </p>
              <input
                ref={fileInputRef}
                id="notetype-import-file"
                type="file"
                accept=".colpkg,.apkg"
                onChange={handleFileSelect}
                className="hidden"
              />
              <div className="pt-2">
                <button
                  id="btn-pick-notetype-file"
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-primary"
                >
                  {isImporting ? "Lendo arquivo…" : "Escolher arquivo .colpkg ou .apkg"}
                </button>
              </div>
            </div>

            {pendingImports.length > 0 ? (
              <div className="flex flex-col gap-3">
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {pendingImports.map((nt) => (
                    <li key={nt.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 bg-white p-3.5 transition-colors hover:border-stone-300">
                        <input
                          type="checkbox"
                          checked={selectedImportIds.has(nt.id)}
                          onChange={() => toggleImportSelection(nt.id)}
                          className="mt-1 h-4 w-4 accent-stone-900"
                        />
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-stone-900">{nt.name}</span>
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                              {nt.kind === "cloze" ? "Cloze" : "Normal"}
                            </span>
                            {nt.ankiId ? (
                              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-800">
                                ID: {nt.ankiId}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-xs text-stone-600">
                            Campos: <code className="font-mono">{nt.fields.join(", ")}</code>
                          </span>
                          <span className="text-[11px] text-stone-500">
                            {nt.templates.length} template(s):{" "}
                            {nt.templates.map((t) => t.name).join(", ")}
                          </span>
                        </div>
                      </label>
                    </li>
                  ))}
                </ul>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingImports([]);
                      setSelectedImportIds(new Set());
                    }}
                    className="btn-secondary"
                  >
                    Limpar seleção
                  </button>
                  <button
                    id="btn-confirm-import-notetypes"
                    type="button"
                    onClick={handleConfirmImport}
                    className="btn-primary"
                  >
                    Importar selecionados ({selectedImportIds.size})
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
