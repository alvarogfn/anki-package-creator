import { useEffect, useMemo, useState } from "react";
import { BackupModal } from "../components/BackupModal";
import { CardPreview } from "../components/CardPreview";
import { HistoryModal } from "../components/HistoryModal";
import { LexicalFieldEditor } from "../components/LexicalFieldEditor";
import { Modal } from "../components/Modal";
import { exportCardsToApkg } from "../lib/apkg";
import { hasMathJax } from "../lib/mathjax";
import {
  NOTE_TYPE_LABELS,
  type BackupPayload,
  type CardNoteType,
  type CardRevision,
  type StudyCard,
  type WorkspaceData,
} from "../lib/schemas";
import {
  clearWorkspaceStorage,
  createId,
  createSeedWorkspace,
  loadWorkspace,
  saveWorkspace,
} from "../lib/storage";

interface DraftState {
  deck: string;
  noteType: CardNoteType;
  front: string;
  back: string;
  tagsInput: string;
}

type EditorMode = "code" | "lexical";

function cardToDraft(card: StudyCard): DraftState {
  return {
    deck: card.deck,
    noteType: card.noteType,
    front: card.front,
    back: card.back,
    tagsInput: card.tags.join(", "),
  };
}

function parseTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  );
}

function stripSnippet(content: string): string {
  return (
    content
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "(Card sem conteúdo)"
  );
}

export function HomePage() {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>({
    deck: "Matemática::Álgebra",
    noteType: "basic",
    front: "",
    back: "",
    tagsInput: "",
  });
  const [editorMode, setEditorMode] = useState<EditorMode>("code");
  const [searchQuery, setSearchQuery] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "error"; message: string } | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    let active = true;
    loadWorkspace().then((loaded) => {
      if (!active) return;
      setWorkspace(loaded);
      const firstCard = loaded.cards[0];
      if (firstCard) {
        setSelectedCardId(firstCard.id);
        setDraft(cardToDraft(firstCard));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const selectedCard = useMemo(
    () => workspace?.cards.find((card) => card.id === selectedCardId) ?? null,
    [selectedCardId, workspace],
  );

  const filteredCards = useMemo(() => {
    if (!workspace) return [];
    const query = searchQuery.trim().toLowerCase();
    if (!query) return workspace.cards;
    return workspace.cards.filter(
      (card) =>
        card.front.toLowerCase().includes(query) ||
        card.back.toLowerCase().includes(query) ||
        card.deck.toLowerCase().includes(query) ||
        card.tags.some((tag) => tag.toLowerCase().includes(query)),
    );
  }, [searchQuery, workspace]);

  async function persist(next: WorkspaceData, feedback?: string) {
    setWorkspace(next);
    try {
      await saveWorkspace(next);
      if (feedback) {
        setToast({ type: "ok", message: feedback });
      }
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Erro ao salvar localmente.",
      });
    }
  }

  function handleSelectCard(card: StudyCard) {
    setSelectedCardId(card.id);
    setDraft(cardToDraft(card));
    setIsDirty(false);
  }

  function updateDraft<K extends keyof DraftState>(key: K, value: DraftState[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  async function handleCreateCard() {
    if (!workspace) return;
    const now = new Date().toISOString();
    const newCard: StudyCard = {
      id: createId(),
      deck: workspace.settings.defaultDeck || "Geral",
      noteType: "basic",
      front: "",
      back: "",
      tags: [],
      createdAt: now,
      updatedAt: now,
    };

    const revision: CardRevision = {
      id: createId(),
      cardId: newCard.id,
      action: "created",
      timestamp: now,
      snapshot: {
        deck: newCard.deck,
        noteType: newCard.noteType,
        front: newCard.front,
        back: newCard.back,
        tags: [],
      },
    };

    const next: WorkspaceData = {
      ...workspace,
      cards: [newCard, ...workspace.cards],
      history: [revision, ...workspace.history],
    };

    setSelectedCardId(newCard.id);
    setDraft(cardToDraft(newCard));
    setIsDirty(false);
    await persist(next, "Novo card criado.");
  }

  async function handleSaveCard() {
    if (!workspace) return;
    const now = new Date().toISOString();
    const normalizedDeck = draft.deck.trim() || workspace.settings.defaultDeck || "Geral";
    const tags = parseTags(draft.tagsInput);

    if (!selectedCard) {
      const created: StudyCard = {
        id: createId(),
        deck: normalizedDeck,
        noteType: draft.noteType,
        front: draft.front,
        back: draft.back,
        tags,
        createdAt: now,
        updatedAt: now,
      };
      const revision: CardRevision = {
        id: createId(),
        cardId: created.id,
        action: "created",
        timestamp: now,
        snapshot: {
          deck: created.deck,
          noteType: created.noteType,
          front: created.front,
          back: created.back,
          tags,
        },
      };
      setSelectedCardId(created.id);
      setIsDirty(false);
      await persist(
        {
          ...workspace,
          cards: [created, ...workspace.cards],
          history: [revision, ...workspace.history],
          settings: { ...workspace.settings, defaultDeck: normalizedDeck },
        },
        "Card salvo com nova revisão.",
      );
      return;
    }

    const updated: StudyCard = {
      ...selectedCard,
      deck: normalizedDeck,
      noteType: draft.noteType,
      front: draft.front,
      back: draft.back,
      tags,
      updatedAt: now,
    };

    const revision: CardRevision = {
      id: createId(),
      cardId: updated.id,
      action: "updated",
      timestamp: now,
      snapshot: {
        deck: updated.deck,
        noteType: updated.noteType,
        front: updated.front,
        back: updated.back,
        tags,
      },
    };

    setIsDirty(false);
    await persist(
      {
        ...workspace,
        cards: workspace.cards.map((card) => (card.id === updated.id ? updated : card)),
        history: [revision, ...workspace.history],
        settings: { ...workspace.settings, defaultDeck: normalizedDeck },
      },
      "Alterações salvas no histórico.",
    );
  }

  async function handleDuplicateCard() {
    if (!workspace || !selectedCard) return;
    const now = new Date().toISOString();
    const copy: StudyCard = {
      ...selectedCard,
      id: createId(),
      deck: draft.deck.trim() || selectedCard.deck,
      noteType: draft.noteType,
      front: draft.front,
      back: draft.back,
      tags: parseTags(draft.tagsInput),
      createdAt: now,
      updatedAt: now,
    };
    const revision: CardRevision = {
      id: createId(),
      cardId: copy.id,
      action: "created",
      timestamp: now,
      snapshot: {
        deck: copy.deck,
        noteType: copy.noteType,
        front: copy.front,
        back: copy.back,
        tags: [...copy.tags],
      },
    };

    setSelectedCardId(copy.id);
    setDraft(cardToDraft(copy));
    setIsDirty(false);
    await persist(
      {
        ...workspace,
        cards: [copy, ...workspace.cards],
        history: [revision, ...workspace.history],
      },
      "Card duplicado.",
    );
  }

  async function handleConfirmDelete() {
    if (!workspace || !selectedCard) return;
    const remaining = workspace.cards.filter((card) => card.id !== selectedCard.id);
    const nextSelected = remaining[0] ?? null;

    setSelectedCardId(nextSelected?.id ?? null);
    setDraft(
      nextSelected
        ? cardToDraft(nextSelected)
        : {
            deck: workspace.settings.defaultDeck,
            noteType: "basic",
            front: "",
            back: "",
            tagsInput: "",
          },
    );
    setIsDirty(false);
    setDeleteOpen(false);
    await persist(
      {
        ...workspace,
        cards: remaining,
      },
      "Card removido da lista.",
    );
  }

  async function handleRestoreRevision(revision: CardRevision) {
    if (!workspace) return;
    const now = new Date().toISOString();
    const existing = workspace.cards.find((card) => card.id === revision.cardId);

    const restoredCard: StudyCard = existing
      ? {
          ...existing,
          deck: revision.snapshot.deck,
          noteType: revision.snapshot.noteType,
          front: revision.snapshot.front,
          back: revision.snapshot.back,
          tags: [...revision.snapshot.tags],
          updatedAt: now,
        }
      : {
          id: revision.cardId,
          deck: revision.snapshot.deck,
          noteType: revision.snapshot.noteType,
          front: revision.snapshot.front,
          back: revision.snapshot.back,
          tags: [...revision.snapshot.tags],
          createdAt: now,
          updatedAt: now,
        };

    const newRevision: CardRevision = {
      id: createId(),
      cardId: restoredCard.id,
      action: "restored",
      timestamp: now,
      snapshot: {
        deck: restoredCard.deck,
        noteType: restoredCard.noteType,
        front: restoredCard.front,
        back: restoredCard.back,
        tags: [...restoredCard.tags],
      },
    };

    const nextCards = existing
      ? workspace.cards.map((card) => (card.id === restoredCard.id ? restoredCard : card))
      : [restoredCard, ...workspace.cards];

    setSelectedCardId(restoredCard.id);
    setDraft(cardToDraft(restoredCard));
    setIsDirty(false);
    await persist(
      {
        ...workspace,
        cards: nextCards,
        history: [newRevision, ...workspace.history],
      },
      "Versão restaurada do histórico.",
    );
  }

  async function handleExportApkg() {
    if (!workspace) return;
    const cardsToExport =
      selectedCard && isDirty
        ? workspace.cards.map((card) =>
            card.id === selectedCard.id
              ? {
                  ...card,
                  deck: draft.deck.trim() || card.deck,
                  noteType: draft.noteType,
                  front: draft.front,
                  back: draft.back,
                  tags: parseTags(draft.tagsInput),
                }
              : card,
          )
        : workspace.cards;

    setIsExporting(true);
    try {
      await exportCardsToApkg(cardsToExport, workspace.settings.packageName);
      setToast({
        type: "ok",
        message: `Pacote .apkg exportado com ${cardsToExport.length} card(s).`,
      });
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Erro ao gerar pacote .apkg.",
      });
    } finally {
      setIsExporting(false);
    }
  }

  async function handleBackupExported(exportedAt: string) {
    if (!workspace) return;
    await persist({
      ...workspace,
      settings: {
        ...workspace.settings,
        lastBackupAt: exportedAt,
      },
    });
  }

  async function handleRestoreBackup(payload: BackupPayload, mode: "replace" | "merge") {
    if (!workspace) return;
    const now = new Date().toISOString();

    if (mode === "replace") {
      const first = payload.data.cards[0] ?? null;
      setSelectedCardId(first?.id ?? null);
      if (first) setDraft(cardToDraft(first));
      setIsDirty(false);
      await persist(payload.data, "Backup restaurado (substituição completa).");
      return;
    }

    const cardsById = new Map<string, StudyCard>();
    for (const card of workspace.cards) cardsById.set(card.id, card);
    for (const card of payload.data.cards) cardsById.set(card.id, card);

    const historyById = new Map<string, CardRevision>();
    for (const rev of workspace.history) historyById.set(rev.id, rev);
    for (const rev of payload.data.history) historyById.set(rev.id, rev);

    const mergedCards = Array.from(cardsById.values());
    const nextSelected = mergedCards.find((c) => c.id === selectedCardId) ?? mergedCards[0] ?? null;
    setSelectedCardId(nextSelected?.id ?? null);
    if (nextSelected) setDraft(cardToDraft(nextSelected));
    setIsDirty(false);

    await persist(
      {
        version: 1,
        cards: mergedCards,
        history: Array.from(historyById.values()),
        settings: {
          ...workspace.settings,
          lastBackupAt: now,
        },
      },
      "Backup mesclado com os cards atuais.",
    );
  }

  async function handleResetSamples() {
    const seed = createSeedWorkspace();
    const first = seed.cards[0];
    setSelectedCardId(first?.id ?? null);
    if (first) setDraft(cardToDraft(first));
    setIsDirty(false);
    await persist(seed, "Exemplos restaurados.");
  }

  async function handleClearAll() {
    await clearWorkspaceStorage();
    const empty: WorkspaceData = {
      version: 1,
      cards: [],
      history: [],
      settings: {
        packageName: "anki-package-creator",
        defaultDeck: "Geral",
        lastBackupAt: null,
      },
    };
    setSelectedCardId(null);
    setDraft({
      deck: "Geral",
      noteType: "basic",
      front: "",
      back: "",
      tagsInput: "",
    });
    setIsDirty(false);
    setWorkspace(empty);
  }

  function insertCodeSnippet(field: "front" | "back", snippet: string) {
    setDraft((prev) => ({
      ...prev,
      [field]: prev[field] ? `${prev[field]}${snippet}` : snippet,
    }));
    setIsDirty(true);
  }

  if (!workspace) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-stone-500">
        Carregando workspace local…
      </div>
    );
  }

  const parsedDraftTags = parseTags(draft.tagsInput);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Editor de pacotes Anki com MathJax</h1>

      {/* Barra de ferramentas superior */}
      <section
        aria-label="Barra de ferramentas do pacote"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor="package-name-input">
            Nome do pacote APKG
          </label>
          <input
            id="package-name-input"
            type="text"
            value={workspace.settings.packageName}
            onChange={(event) => {
              const nextName = event.target.value;
              void persist({
                ...workspace,
                settings: { ...workspace.settings, packageName: nextName },
              });
            }}
            placeholder="nome-do-pacote"
            className="w-48 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 font-mono text-xs text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white sm:w-56"
          />

          <button
            id="btn-new-card"
            type="button"
            onClick={handleCreateCard}
            className="btn-secondary"
          >
            + Novo card
          </button>

          <button id="btn-save-card" type="button" onClick={handleSaveCard} className="btn-primary">
            Salvar card
          </button>

          <button
            id="btn-duplicate-card"
            type="button"
            disabled={!selectedCard}
            onClick={handleDuplicateCard}
            className="btn-secondary"
          >
            Duplicar
          </button>

          <button
            id="btn-delete-card"
            type="button"
            disabled={!selectedCard}
            onClick={() => setDeleteOpen(true)}
            className="btn-danger"
          >
            Excluir
          </button>

          <span
            className={[
              "rounded-md px-2 py-1 text-xs font-medium",
              isDirty ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600",
            ].join(" ")}
          >
            {isDirty ? "Alterações não salvas" : "Salvo no IndexedDB"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-open-history"
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="btn-secondary"
          >
            Histórico ({workspace.history.length})
          </button>

          <button
            id="btn-open-backup"
            type="button"
            onClick={() => setBackupOpen(true)}
            className="btn-secondary"
          >
            Backup
          </button>

          <button
            id="btn-export-apkg"
            type="button"
            disabled={isExporting || workspace.cards.length === 0}
            onClick={handleExportApkg}
            className="btn-primary"
          >
            {isExporting ? "Gerando .apkg…" : `Exportar .apkg (${workspace.cards.length})`}
          </button>
        </div>
      </section>

      {toast ? (
        <div
          role="status"
          className={[
            "rounded-xl border px-4 py-2.5 text-sm font-medium",
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900",
          ].join(" ")}
        >
          {toast.message}
        </div>
      ) : null}

      {/* Grid principal: sidebar sticky + editor lado a lado + preview */}
      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Lista sticky de cards à esquerda */}
        <aside
          aria-label="Lista de cards criados"
          className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
              Cards ({workspace.cards.length})
            </h2>
            <button
              type="button"
              onClick={handleCreateCard}
              className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-50"
            >
              + Criar
            </button>
          </div>

          <input
            id="card-search-input"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Buscar por texto, baralho ou tag…"
            className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
          />

          <ul className="m-0 flex list-none flex-col gap-2 overflow-y-auto p-0 pr-0.5">
            {filteredCards.length === 0 ? (
              <li className="rounded-xl border border-dashed border-stone-200 p-4 text-center text-xs text-stone-500">
                Nenhum card encontrado.
              </li>
            ) : (
              filteredCards.map((card) => {
                const isSelected = card.id === selectedCardId;
                const mathBadge = hasMathJax(card.front) || hasMathJax(card.back);
                return (
                  <li key={card.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectCard(card)}
                      className={[
                        "flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors",
                        isSelected
                          ? "border-stone-900 bg-stone-900 text-stone-50"
                          : "border-stone-200 bg-stone-50/70 text-stone-900 hover:border-stone-300 hover:bg-white",
                      ].join(" ")}
                    >
                      <span className="line-clamp-2 text-xs font-medium leading-snug">
                        {stripSnippet(card.front)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={[
                            "truncate text-[10px] font-medium",
                            isSelected ? "text-stone-300" : "text-stone-500",
                          ].join(" ")}
                        >
                          {card.deck}
                        </span>
                        <span
                          className={[
                            "ml-auto rounded px-1.5 py-0.5 text-[10px]",
                            isSelected
                              ? "bg-stone-700 text-stone-100"
                              : "bg-stone-200/80 text-stone-700",
                          ].join(" ")}
                        >
                          {NOTE_TYPE_LABELS[card.noteType]}
                        </span>
                        {mathBadge ? (
                          <span
                            className={[
                              "rounded px-1.5 py-0.5 font-mono text-[10px] font-medium",
                              isSelected
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-amber-50 text-amber-800",
                            ].join(" ")}
                          >
                            fx
                          </span>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </aside>

        {/* Área lado a lado: Editor à esquerda + Preview à direita */}
        <section className="grid min-w-0 items-stretch gap-5 xl:grid-cols-2">
          {/* Coluna do Editor */}
          <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Editor do card
              </h2>
              <div
                role="tablist"
                aria-label="Modo de edição"
                className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
              >
                <button
                  id="editor-mode-code"
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "code"}
                  onClick={() => setEditorMode("code")}
                  className={[
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    editorMode === "code"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900",
                  ].join(" ")}
                >
                  Código
                </button>
                <button
                  id="editor-mode-lexical"
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "lexical"}
                  onClick={() => setEditorMode("lexical")}
                  className={[
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    editorMode === "lexical"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900",
                  ].join(" ")}
                >
                  Lexical
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Baralho</span>
                <input
                  id="field-deck"
                  type="text"
                  value={draft.deck}
                  onChange={(event) => updateDraft("deck", event.target.value)}
                  placeholder="Ex: Matemática::Álgebra"
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Tipo de nota</span>
                <select
                  id="field-note-type"
                  value={draft.noteType}
                  onChange={(event) => updateDraft("noteType", event.target.value as CardNoteType)}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                >
                  <option value="basic">Básico</option>
                  <option value="basic_reversed">Básico + Invertido</option>
                  <option value="cloze">Omissão (Cloze)</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-stone-600">
                Tags <span className="text-stone-400">(separadas por vírgula)</span>
              </span>
              <input
                id="field-tags"
                type="text"
                value={draft.tagsInput}
                onChange={(event) => updateDraft("tagsInput", event.target.value)}
                placeholder="ex: cálculo, prova-1, mathjax"
                className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
              />
            </label>

            {editorMode === "code" ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="field-front-code"
                      className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                    >
                      {draft.noteType === "cloze"
                        ? "Texto (use {{c1::...}})"
                        : "Frente (HTML / LaTeX)"}
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => insertCodeSnippet("front", " \\(a^2 + b^2 = c^2\\)")}
                        className="toolbar-chip font-mono text-[11px]"
                      >
                        {"\\(…\\)"}
                      </button>
                      <button
                        type="button"
                        onClick={() => insertCodeSnippet("front", "\n\\[f(x) = x^2\\]")}
                        className="toolbar-chip font-mono text-[11px]"
                      >
                        {"\\[…\\]"}
                      </button>
                      <button
                        type="button"
                        onClick={() => insertCodeSnippet("front", " {{c1::omissão}}")}
                        className="toolbar-chip font-mono text-[11px]"
                      >
                        Cloze
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="field-front-code"
                    value={draft.front}
                    onChange={(event) => updateDraft("front", event.target.value)}
                    rows={6}
                    placeholder="Escreva a pergunta em HTML ou LaTeX: \(ax^2 + bx + c = 0\)"
                    className="w-full resize-y rounded-xl border border-stone-200 bg-stone-50 p-3.5 font-mono text-[13px] leading-relaxed text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="field-back-code"
                      className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                    >
                      {draft.noteType === "cloze" ? "Extra (HTML / LaTeX)" : "Verso (HTML / LaTeX)"}
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => insertCodeSnippet("back", " \\(\\Delta = b^2 - 4ac\\)")}
                        className="toolbar-chip font-mono text-[11px]"
                      >
                        {"\\(…\\)"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          insertCodeSnippet(
                            "back",
                            "\n\\[x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\\]",
                          )
                        }
                        className="toolbar-chip font-mono text-[11px]"
                      >
                        {"\\[…\\]"}
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="field-back-code"
                    value={draft.back}
                    onChange={(event) => updateDraft("back", event.target.value)}
                    rows={7}
                    placeholder="Escreva a resposta, explicação ou fórmulas em bloco $$...$$"
                    className="w-full resize-y rounded-xl border border-stone-200 bg-stone-50 p-3.5 font-mono text-[13px] leading-relaxed text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <LexicalFieldEditor
                  id="field-front-lexical"
                  label={draft.noteType === "cloze" ? "Texto (use {{c1::...}})" : "Frente"}
                  value={draft.front}
                  placeholder="Digite a pergunta ou insira fórmulas MathJax…"
                  onChange={(html) => updateDraft("front", html)}
                />
                <LexicalFieldEditor
                  id="field-back-lexical"
                  label={draft.noteType === "cloze" ? "Extra" : "Verso"}
                  value={draft.back}
                  placeholder="Digite a resposta ou insira fórmulas MathJax…"
                  onChange={(html) => updateDraft("back", html)}
                />
              </div>
            )}
          </div>

          {/* Coluna do Preview */}
          <div className="min-w-0">
            <CardPreview
              deck={draft.deck}
              noteType={draft.noteType}
              front={draft.front}
              back={draft.back}
              tags={parsedDraftTags}
            />
          </div>
        </section>
      </div>

      {/* Modais com @floating-ui/react */}
      <HistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        history={workspace.history}
        selectedCardId={selectedCardId}
        onRestore={handleRestoreRevision}
      />

      <BackupModal
        open={backupOpen}
        onOpenChange={setBackupOpen}
        workspace={workspace}
        onBackupExported={handleBackupExported}
        onRestoreBackup={handleRestoreBackup}
        onResetSamples={handleResetSamples}
        onClearAll={handleClearAll}
      />

      <Modal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Excluir card"
        description="O card será removido da lista atual. Revisões já salvas permanecem no histórico para restauração."
        size="sm"
      >
        <div className="flex flex-col gap-5">
          <p className="m-0 rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700">
            {selectedCard ? stripSnippet(selectedCard.front) : ""}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="button" onClick={handleConfirmDelete} className="btn-danger">
              Confirmar exclusão
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
