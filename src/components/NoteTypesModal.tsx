import { useRef, useState } from "react";
import { importNoteTypesFromFile } from "../lib/notetypeImport";
import { type CustomNoteType } from "../lib/schemas";
import { createId } from "../lib/storage";
import { Modal } from "./Modal";

interface NoteTypesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  noteTypes: CustomNoteType[];
  onAddNoteTypes: (newTypes: CustomNoteType[]) => void;
  onDeleteNoteType: (id: string) => void;
}

type ModalTab = "manage" | "create" | "import";

const SOURCE_LABELS: Record<CustomNoteType["source"], string> = {
  custom: "Personalizado",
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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<ModalTab>("manage");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; message: string } | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"normal" | "cloze">("normal");
  const [fieldsInput, setFieldsInput] = useState("Frente, Verso, Extra");
  const [questionFormat, setQuestionFormat] = useState("{{Frente}}");
  const [answerFormat, setAnswerFormat] = useState(
    '{{FrontSide}}\n<hr id="answer">\n{{Verso}}\n{{#Extra}}<div style="margin-top: 12px; font-size: 0.875em; color: #78716c;">{{Extra}}</div>{{/Extra}}',
  );
  const [css, setCss] = useState("");

  // Import state
  const [isImporting, setIsImporting] = useState(false);
  const [pendingImports, setPendingImports] = useState<CustomNoteType[]>([]);
  const [selectedImportIds, setSelectedImportIds] = useState<Set<string>>(new Set());

  function resetCreateForm() {
    setName("");
    setKind("normal");
    setFieldsInput("Frente, Verso, Extra");
    setQuestionFormat("{{Frente}}");
    setAnswerFormat(
      '{{FrontSide}}\n<hr id="answer">\n{{Verso}}\n{{#Extra}}<div style="margin-top: 12px; font-size: 0.875em; color: #78716c;">{{Extra}}</div>{{/Extra}}',
    );
    setCss("");
  }

  function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const fields = Array.from(
      new Set(
        fieldsInput
          .split(",")
          .map((f) => f.trim())
          .filter(Boolean),
      ),
    );

    if (!trimmedName) {
      setFeedback({ type: "error", message: "Informe um nome para o tipo de nota." });
      return;
    }
    if (fields.length === 0) {
      setFeedback({ type: "error", message: "Informe ao menos um campo separado por vírgula." });
      return;
    }

    const firstField = fields[0] ?? "Frente";
    const created: CustomNoteType = {
      id: createId(),
      name: trimmedName,
      kind,
      fields,
      templates: [
        {
          name: "Card 1",
          questionFormat:
            questionFormat.trim() ||
            (kind === "cloze" ? `{{cloze:${firstField}}}` : `{{${firstField}}}`),
          answerFormat: answerFormat.trim() || "{{FrontSide}}",
        },
      ],
      css,
      source: "custom",
      createdAt: new Date().toISOString(),
    };

    onAddNoteTypes([created]);
    resetCreateForm();
    setTab("manage");
    setFeedback({ type: "ok", message: `Tipo "${created.name}" criado com sucesso.` });
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setFeedback(null);
    setPendingImports([]);

    try {
      const found = await importNoteTypesFromFile(file);
      setPendingImports(found);
      setSelectedImportIds(new Set(found.map((nt) => nt.id)));
      setFeedback({
        type: "ok",
        message: `${found.length} tipo(s) de nota encontrado(s) em "${file.name}". Selecione quais deseja importar.`,
      });
    } catch (err) {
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
      setFeedback({ type: "error", message: "Selecione pelo menos um tipo para importar." });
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
        onOpenChange(next);
      }}
      title="Tipos de nota (Card Types)"
      description="Crie novos tipos de card ou importe diretamente de pacotes .apkg e arquivos .txt do Anki."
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
              ["create", "Criar novo"],
              ["import", "Importar .apkg / .txt"],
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
                  Nenhum tipo personalizado criado ou importado ainda.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("import")}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    Importar de .apkg / .txt
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("create")}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Criar manualmente
                  </button>
                </div>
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
                      onClick={() => {
                        onDeleteNoteType(nt.id);
                        setFeedback({ type: "ok", message: `Tipo "${nt.name}" removido.` });
                      }}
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

        {tab === "create" ? (
          <form onSubmit={handleCreateSubmit} className="flex flex-col gap-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Nome do tipo</span>
                <input
                  id="new-notetype-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Vocabulário + Exemplo"
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-stone-400 focus:bg-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Comportamento</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "normal" | "cloze")}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-stone-400 focus:bg-white"
                >
                  <option value="normal">Normal (Frente / Verso / Extras)</option>
                  <option value="cloze">Omissão (Cloze)</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">
                Campos <span className="text-stone-400">(separados por vírgula)</span>
              </span>
              <input
                id="new-notetype-fields"
                type="text"
                value={fieldsInput}
                onChange={(e) => setFieldsInput(e.target.value)}
                placeholder="Frente, Verso, Exemplo, Dica"
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 font-mono text-xs outline-none focus:border-stone-400 focus:bg-white"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">Template da Frente (HTML)</span>
              <textarea
                rows={3}
                value={questionFormat}
                onChange={(e) => setQuestionFormat(e.target.value)}
                className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 font-mono text-xs outline-none focus:border-stone-400 focus:bg-white"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">Template do Verso (HTML)</span>
              <textarea
                rows={4}
                value={answerFormat}
                onChange={(e) => setAnswerFormat(e.target.value)}
                className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 font-mono text-xs outline-none focus:border-stone-400 focus:bg-white"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">CSS opcional</span>
              <textarea
                rows={2}
                value={css}
                onChange={(e) => setCss(e.target.value)}
                placeholder=".card { font-size: 18px; }"
                className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 font-mono text-xs outline-none focus:border-stone-400 focus:bg-white"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setTab("manage")} className="btn-secondary">
                Cancelar
              </button>
              <button id="btn-submit-new-notetype" type="submit" className="btn-primary">
                Criar tipo de nota
              </button>
            </div>
          </form>
        ) : null}

        {tab === "import" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 p-5 text-center">
              <p className="m-0 text-sm font-medium text-stone-800">
                Selecione um pacote <code>.apkg</code>, <code>.colpkg</code> ou exportação{" "}
                <code>.txt</code> do Anki
              </p>
              <p className="m-0 text-xs text-stone-500">
                Para <code>.apkg</code> e <code>.colpkg</code>, extrai os <strong>IDs reais</strong>
                , nome, campos, templates e CSS direto do arquivo para evitar tipos duplicados (
                <code>+</code> / <code>++</code>) no Anki. Para <code>.txt</code>, lê cabeçalhos{" "}
                <code>#notetype:</code>, <code>#separator:</code> e <code>#columns:</code>.
              </p>
              <input
                ref={fileInputRef}
                id="notetype-import-file"
                type="file"
                accept=".apkg,.colpkg,.txt,text/plain"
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
                  {isImporting ? "Lendo arquivo…" : "Escolher arquivo .apkg, .colpkg ou .txt"}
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
                          className="mt-1"
                        />
                        <div className="flex flex-col gap-1">
                          <span className="text-sm font-semibold text-stone-900">{nt.name}</span>
                          <span className="font-mono text-xs text-stone-600">
                            Campos: {nt.fields.join(", ")}
                          </span>
                          <span className="text-xs text-stone-500">
                            {nt.templates.length} template(s) •{" "}
                            {nt.kind === "cloze" ? "Cloze" : "Normal"}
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
                    Cancelar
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
