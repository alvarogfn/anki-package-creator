import { useEffect, useMemo, useRef, useState } from "react";

import { BackupModal } from "components/backup-modal";
import { CardContextMenu } from "components/card-context-menu";
import { FieldPreviewBox } from "components/field-preview-box";
import { HighlightedTextarea } from "components/highlighted-textarea";
import { HistoryModal } from "components/history-modal";
import { LexicalFieldEditor } from "components/lexical-field-editor";
import { MediaLibraryPane } from "components/media-library-pane";
import { Modal } from "components/modal";
import { NoteTypesModal } from "components/note-types-modal";
import { PreviewCssModal } from "components/preview-css-modal";
import { TypstConfigModal } from "components/typst-config-modal";
import { TypstToggle } from "components/typst-toggle";
import { exportCardsToApkg } from "lib/apkg";
import { hasMathJax } from "lib/mathjax";
import { deleteMediaBytes } from "lib/media-storage";
import {
  DEFAULT_TYPST_HEADER,
  getCardDisplayId,
  getNoteTypeLabel,
  isBuiltinNoteType,
  type BackupPayload,
  type CardNoteType,
  type CardRevision,
  type CustomNoteType,
  type MediaAsset,
  type StudyCard,
  type WorkspaceData,
} from "lib/schemas";
import { usePageSeo } from "lib/seo";
import {
  clearWorkspaceStorage,
  createId,
  createSeedWorkspace,
  loadWorkspace,
  saveWorkspace,
} from "lib/storage";

interface DraftState {
  back: string;
  deck: string;
  fieldValues: Record<string, string>;
  front: string;
  noteType: CardNoteType;
  tagsInput: string;
}

type EditorMode = "code" | "lexical";

const LONG_PRESS_MS = 450;

function cardToDraft(card: StudyCard): DraftState {
  return {
    back: card.back,
    deck: card.deck,
    fieldValues: card.fieldValues ? { ...card.fieldValues } : {},
    front: card.front,
    noteType: card.noteType,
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

function truncateSnippet(content: string, maxLength = 240): string {
  const clean = stripSnippet(content);
  return clean.length > maxLength ? `${clean.slice(0, maxLength)}…` : clean;
}

export function HomePage() {
  usePageSeo({
    canonicalPath: "/",
    description:
      "Como criar cards Anki no navegador de graça e sem anúncios: editor web com preview em tempo real, MathJax, Typst em SVG (Lilaq, CeTZ), imagens, vídeos e exportação .apkg.",
    title: "Editor Web Anki Gratuito e Sem Anúncios — Criar Cards com Typst e MathJax",
  });

  const [workspace, setWorkspace] = useState<null | WorkspaceData>(null);
  const [selectedCardId, setSelectedCardId] = useState<null | string>(null);
  const [draft, setDraft] = useState<DraftState>({
    back: "",
    deck: "Matemática::Álgebra",
    fieldValues: {},
    front: "",
    noteType: "basic",
    tagsInput: "",
  });
  const [editorMode, setEditorMode] = useState<EditorMode>("lexical");
  const [searchQuery, setSearchQuery] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "error" | "ok" } | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [noteTypesOpen, setNoteTypesOpen] = useState(false);
  const [typstConfigOpen, setTypstConfigOpen] = useState(false);
  const [previewCssOpen, setPreviewCssOpen] = useState(false);
  const [deleteTargetCard, setDeleteTargetCard] = useState<null | StudyCard>(null);

  // Floating context menu state (long-press / right-click on card list item)
  const [ctxMenu, setCtxMenu] = useState<{
    card: null | StudyCard;
    open: boolean;
    position: { x: number; y: number } | null;
  }>({ card: null, open: false, position: null });

  const longPressTimerRef = useRef<null | number>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const frontTextareaRef = useRef<HTMLTextAreaElement>(null);
  const backTextareaRef = useRef<HTMLTextAreaElement>(null);
  const activeEditorRef = useRef<{
    insert: (text: string) => void;
    label: string;
  } | null>(null);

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

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => () => cancelLongPress(), []);

  const customNoteTypes = useMemo(() => workspace?.noteTypes ?? [], [workspace]);

  const activeCustomNoteType = useMemo(
    () =>
      isBuiltinNoteType(draft.noteType)
        ? undefined
        : customNoteTypes.find((nt) => nt.id === draft.noteType),
    [customNoteTypes, draft.noteType],
  );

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
        setToast({ message: feedback, type: "ok" });
      }
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : "Erro ao salvar localmente.",
        type: "error",
      });
    }
  }

  function handleSelectCard(card: StudyCard) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setSelectedCardId(card.id);
    setDraft(cardToDraft(card));
    setIsDirty(false);
  }

  function updateDraft<K extends keyof DraftState>(key: K, value: DraftState[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  function updateCustomField(fieldName: string, value: string, index: number) {
    setDraft((prev) => ({
      ...prev,
      back: index === 1 ? value : prev.back,
      fieldValues: {
        ...prev.fieldValues,
        [fieldName]: value,
      },
      front: index === 0 ? value : prev.front,
    }));
    setIsDirty(true);
  }

  function handleNoteTypeChange(nextType: CardNoteType) {
    const customDef = customNoteTypes.find((nt) => nt.id === nextType);
    if (customDef) {
      const nextFields: Record<string, string> = { ...draft.fieldValues };
      customDef.fields.forEach((fieldName, idx) => {
        if (nextFields[fieldName] === undefined) {
          nextFields[fieldName] = idx === 0 ? draft.front : idx === 1 ? draft.back : "";
        }
      });
      setDraft((prev) => ({
        ...prev,
        fieldValues: nextFields,
        noteType: nextType,
      }));
    } else {
      setDraft((prev) => ({ ...prev, noteType: nextType }));
    }
    setIsDirty(true);
  }

  async function handleCreateCard() {
    if (!workspace) return;
    const now = new Date().toISOString();
    const defaultNoteType = customNoteTypes[0]?.id ?? "basic";
    const newCard: StudyCard = {
      back: "",
      createdAt: now,
      deck: workspace.settings.defaultDeck || "Geral",
      fieldValues: {},
      front: "",
      id: createId(),
      noteType: defaultNoteType,
      tags: [],
      updatedAt: now,
    };

    const revision: CardRevision = {
      action: "created",
      cardId: newCard.id,
      id: createId(),
      snapshot: {
        back: newCard.back,
        deck: newCard.deck,
        fieldValues: {},
        front: newCard.front,
        noteType: newCard.noteType,
        tags: [],
      },
      timestamp: now,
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
    const fieldValues = activeCustomNoteType ? { ...draft.fieldValues } : undefined;

    if (!selectedCard) {
      const created: StudyCard = {
        back: draft.back,
        createdAt: now,
        deck: normalizedDeck,
        fieldValues,
        front: draft.front,
        id: createId(),
        noteType: draft.noteType,
        tags,
        updatedAt: now,
      };
      const revision: CardRevision = {
        action: "created",
        cardId: created.id,
        id: createId(),
        snapshot: {
          back: created.back,
          deck: created.deck,
          fieldValues,
          front: created.front,
          noteType: created.noteType,
          tags,
        },
        timestamp: now,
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
      back: draft.back,
      deck: normalizedDeck,
      fieldValues,
      front: draft.front,
      noteType: draft.noteType,
      tags,
      updatedAt: now,
    };

    const revision: CardRevision = {
      action: "updated",
      cardId: updated.id,
      id: createId(),
      snapshot: {
        back: updated.back,
        deck: updated.deck,
        fieldValues,
        front: updated.front,
        noteType: updated.noteType,
        tags,
      },
      timestamp: now,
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

  useEffect(() => {
    if (!workspace || !selectedCard || !isDirty) {
      return;
    }

    const timer = window.setTimeout(async () => {
      const now = new Date().toISOString();
      const normalizedDeck = draft.deck.trim() || workspace.settings.defaultDeck || "Geral";
      const tags = parseTags(draft.tagsInput);
      const fieldValues = activeCustomNoteType ? { ...draft.fieldValues } : undefined;

      const updated: StudyCard = {
        ...selectedCard,
        back: draft.back,
        deck: normalizedDeck,
        fieldValues,
        front: draft.front,
        noteType: draft.noteType,
        tags,
        updatedAt: now,
      };

      const nextWorkspace: WorkspaceData = {
        ...workspace,
        cards: workspace.cards.map((card) => (card.id === updated.id ? updated : card)),
        settings: { ...workspace.settings, defaultDeck: normalizedDeck },
      };

      setWorkspace(nextWorkspace);
      setIsDirty(false);
      try {
        await saveWorkspace(nextWorkspace);
      } catch (err) {
        setToast({
          message: err instanceof Error ? err.message : "Erro ao salvar automaticamente.",
          type: "error",
        });
      }
    }, 700);

    return () => window.clearTimeout(timer);
  }, [activeCustomNoteType, draft, isDirty, selectedCard, workspace]);

  async function handleDuplicateCard(source?: StudyCard) {
    if (!workspace) return;
    const target = source ?? selectedCard;
    if (!target) return;

    const now = new Date().toISOString();
    const isCurrentDraft = !source || source.id === selectedCardId;
    const copy: StudyCard = {
      ...target,
      back: isCurrentDraft ? draft.back : target.back,
      createdAt: now,
      deck: isCurrentDraft ? draft.deck.trim() || target.deck : target.deck,
      fieldValues: isCurrentDraft ? { ...draft.fieldValues } : target.fieldValues,
      front: isCurrentDraft ? draft.front : target.front,
      id: createId(),
      noteType: isCurrentDraft ? draft.noteType : target.noteType,
      tags: isCurrentDraft ? parseTags(draft.tagsInput) : [...target.tags],
      updatedAt: now,
    };
    const revision: CardRevision = {
      action: "created",
      cardId: copy.id,
      id: createId(),
      snapshot: {
        back: copy.back,
        deck: copy.deck,
        fieldValues: copy.fieldValues,
        front: copy.front,
        noteType: copy.noteType,
        tags: [...copy.tags],
      },
      timestamp: now,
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
    if (!workspace || !deleteTargetCard) return;
    const remaining = workspace.cards.filter((card) => card.id !== deleteTargetCard.id);

    if (deleteTargetCard.id === selectedCardId) {
      const nextSelected = remaining[0] ?? null;
      setSelectedCardId(nextSelected?.id ?? null);
      setDraft(
        nextSelected
          ? cardToDraft(nextSelected)
          : {
              back: "",
              deck: workspace.settings.defaultDeck,
              fieldValues: {},
              front: "",
              noteType: "basic",
              tagsInput: "",
            },
      );
      setIsDirty(false);
    }

    setDeleteTargetCard(null);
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
          back: revision.snapshot.back,
          deck: revision.snapshot.deck,
          fieldValues: revision.snapshot.fieldValues,
          front: revision.snapshot.front,
          noteType: revision.snapshot.noteType,
          tags: [...revision.snapshot.tags],
          updatedAt: now,
        }
      : {
          back: revision.snapshot.back,
          createdAt: now,
          deck: revision.snapshot.deck,
          fieldValues: revision.snapshot.fieldValues,
          front: revision.snapshot.front,
          id: revision.cardId,
          noteType: revision.snapshot.noteType,
          tags: [...revision.snapshot.tags],
          updatedAt: now,
        };

    const newRevision: CardRevision = {
      action: "restored",
      cardId: restoredCard.id,
      id: createId(),
      snapshot: {
        back: restoredCard.back,
        deck: restoredCard.deck,
        fieldValues: restoredCard.fieldValues,
        front: restoredCard.front,
        noteType: restoredCard.noteType,
        tags: [...restoredCard.tags],
      },
      timestamp: now,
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

  async function handleAddNoteTypes(newTypes: CustomNoteType[]) {
    if (!workspace || newTypes.length === 0) return;

    const nextTypes = [...workspace.noteTypes];
    let added = 0;
    let updated = 0;

    for (const incoming of newTypes) {
      const existingIdx = incoming.ankiId
        ? nextTypes.findIndex((nt) => nt.ankiId === incoming.ankiId)
        : nextTypes.findIndex((nt) => nt.id === incoming.id);

      if (existingIdx >= 0) {
        const current = nextTypes[existingIdx];
        if (current) {
          // Preserve existing local id so cards already using this type stay linked
          nextTypes[existingIdx] = {
            ...incoming,
            id: current.id,
          };
          updated += 1;
        }
      } else {
        nextTypes.push(incoming);
        added += 1;
      }
    }

    const summary =
      added > 0 && updated > 0
        ? `${added} tipo(s) adicionado(s) e ${updated} atualizado(s).`
        : updated > 0
          ? `${updated} tipo(s) já existente(s) atualizado(s) sem duplicação.`
          : `${added} tipo(s) de nota adicionado(s).`;

    await persist(
      {
        ...workspace,
        noteTypes: nextTypes,
      },
      summary,
    );
  }

  async function handleDeleteNoteType(id: string) {
    if (!workspace) return;
    const nextTypes = workspace.noteTypes.filter((nt) => nt.id !== id);
    const fallbackTypeId = nextTypes[0]?.id ?? "basic";
    const nextCards = workspace.cards.map((card) =>
      card.noteType === id ? { ...card, noteType: fallbackTypeId } : card,
    );
    if (draft.noteType === id) {
      setDraft((prev) => ({ ...prev, noteType: fallbackTypeId }));
    }
    await persist(
      {
        ...workspace,
        cards: nextCards,
        noteTypes: nextTypes,
      },
      "Tipo de nota removido.",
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
                  back: draft.back,
                  deck: draft.deck.trim() || card.deck,
                  fieldValues: activeCustomNoteType ? { ...draft.fieldValues } : card.fieldValues,
                  front: draft.front,
                  noteType: draft.noteType,
                  tags: parseTags(draft.tagsInput),
                }
              : card,
          )
        : workspace.cards;

    setIsExporting(true);
    try {
      await exportCardsToApkg(cardsToExport, workspace.settings.packageName, workspace.noteTypes, {
        enableTypst: workspace.settings.enableTypst,
        media: workspace.media,
        typstHeader: workspace.settings.typstHeader,
      });
      setToast({
        message: `Pacote .apkg exportado com ${cardsToExport.length} card(s).`,
        type: "ok",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar pacote .apkg.";
      setToast({
        message: msg,
        type: "error",
      });
      if (msg.includes(".colpkg")) {
        setNoteTypesOpen(true);
      }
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

  async function handleRestoreBackup(payload: BackupPayload, mode: "merge" | "replace") {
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

    const typesById = new Map<string, CustomNoteType>();
    for (const nt of workspace.noteTypes) typesById.set(nt.id, nt);
    for (const nt of payload.data.noteTypes) typesById.set(nt.id, nt);

    const mediaById = new Map<string, MediaAsset>();
    for (const item of workspace.media) mediaById.set(item.id, item);
    for (const item of payload.data.media) mediaById.set(item.id, item);

    const mergedCards = Array.from(cardsById.values());
    const nextSelected = mergedCards.find((c) => c.id === selectedCardId) ?? mergedCards[0] ?? null;
    setSelectedCardId(nextSelected?.id ?? null);
    if (nextSelected) setDraft(cardToDraft(nextSelected));
    setIsDirty(false);

    await persist(
      {
        cards: mergedCards,
        history: Array.from(historyById.values()),
        media: Array.from(mediaById.values()),
        noteTypes: Array.from(typesById.values()),
        settings: {
          ...workspace.settings,
          lastBackupAt: now,
        },
        version: 1,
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
      cards: [],
      history: [],
      media: [],
      noteTypes: [],
      settings: {
        defaultDeck: "Geral",
        enableTypst: false,
        lastBackupAt: null,
        packageName: "anki-package-creator",
        previewCss: "",
        typstHeader: DEFAULT_TYPST_HEADER,
      },
      version: 1,
    };
    setSelectedCardId(null);
    setDraft({
      back: "",
      deck: "Geral",
      fieldValues: {},
      front: "",
      noteType: "basic",
      tagsInput: "",
    });
    setIsDirty(false);
    setWorkspace(empty);
  }

  async function handleSaveTypstHeader(nextHeader: string) {
    if (!workspace) return;
    await persist({
      ...workspace,
      settings: {
        ...workspace.settings,
        typstHeader: nextHeader,
      },
    });
  }

  async function handleSavePreviewCss(nextCss: string) {
    if (!workspace) return;
    await persist({
      ...workspace,
      settings: {
        ...workspace.settings,
        previewCss: nextCss,
      },
    });
  }

  useEffect(() => {
    const rawCss = workspace?.settings.previewCss ?? "";
    const styleId = "apc-preview-custom-css";
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

    if (!rawCss.trim()) {
      styleEl?.remove();
      return;
    }

    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    // Scope Anki selectors cleanly to `.card-preview-content` (mapping `.card` -> `.card-preview-content`)
    const scoped = rawCss.replace(
      /(^|})(\s*)([^@{}][^{}]*?)\s*\{/g,
      (_match, brace: string, ws: string, selectorList: string) => {
        const prefixed = selectorList
          .split(",")
          .map((sel) => {
            const trimmed = sel.trim();
            if (!trimmed) return trimmed;
            if (/^\.card\b/.test(trimmed)) {
              return trimmed.replace(/^\.card\b/, ".card-preview-content");
            }
            if (trimmed.startsWith(".card-preview-content")) {
              return trimmed;
            }
            return `.card-preview-content ${trimmed}`;
          })
          .join(", ");
        return `${brace}${ws}${prefixed} {`;
      },
    );

    styleEl.textContent = scoped;
  }, [workspace?.settings.previewCss]);

  async function handleUploadMedia(assets: MediaAsset[]) {
    if (!workspace || assets.length === 0) return;
    await persist(
      {
        ...workspace,
        media: [...assets, ...workspace.media],
      },
      `${assets.length} arquivo(s) de mídia adicionado(s).`,
    );
  }

  async function handleRenameMedia(asset: MediaAsset, newBaseName: string, newFilename: string) {
    if (!workspace) return;
    const escapedOld = asset.filename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const mediaTokenRegex = new RegExp(`\\[\\[media:${escapedOld}(?=\\s*[|\\]])`, "g");

    const nextMedia = workspace.media.map((item) =>
      item.id === asset.id ? { ...item, baseName: newBaseName, filename: newFilename } : item,
    );

    const replaceInStr = (text: string) =>
      text
        .replace(mediaTokenRegex, `[[media:${newFilename}`)
        .replaceAll(`src="${asset.filename}"`, `src="${newFilename}"`);

    const nextCards = workspace.cards.map((card) => ({
      ...card,
      back: replaceInStr(card.back),
      fieldValues: card.fieldValues
        ? Object.fromEntries(Object.entries(card.fieldValues).map(([k, v]) => [k, replaceInStr(v)]))
        : card.fieldValues,
      front: replaceInStr(card.front),
    }));

    setDraft((prev) => ({
      ...prev,
      back: replaceInStr(prev.back),
      fieldValues: Object.fromEntries(
        Object.entries(prev.fieldValues).map(([k, v]) => [k, replaceInStr(v)]),
      ),
      front: replaceInStr(prev.front),
    }));

    await persist(
      {
        ...workspace,
        cards: nextCards,
        media: nextMedia,
      },
      `Arquivo renomeado para ${newFilename}.`,
    );
  }

  async function handleDeleteMedia(asset: MediaAsset) {
    if (!workspace) return;
    await deleteMediaBytes(asset.id);
    await persist(
      {
        ...workspace,
        media: workspace.media.filter((item) => item.id !== asset.id),
      },
      `Mídia "${asset.filename}" removida.`,
    );
  }

  function registerCodeTextarea(
    label: string,
    el: HTMLTextAreaElement,
    target:
      | { field: "back" | "front"; kind: "builtin" }
      | { fieldName: string; index: number; kind: "custom" },
  ) {
    activeEditorRef.current = {
      insert: (text: string) => {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? start;
        const nextCursorPos = start + text.length;

        setDraft((prev) => {
          if (target.kind === "builtin") {
            const current = prev[target.field];
            return {
              ...prev,
              [target.field]: `${current.slice(0, start)}${text}${current.slice(end)}`,
            };
          }
          const current =
            prev.fieldValues[target.fieldName] ??
            (target.index === 0 ? prev.front : target.index === 1 ? prev.back : "");
          const nextValue = `${current.slice(0, start)}${text}${current.slice(end)}`;
          return {
            ...prev,
            back: target.index === 1 ? nextValue : prev.back,
            fieldValues: {
              ...prev.fieldValues,
              [target.fieldName]: nextValue,
            },
            front: target.index === 0 ? nextValue : prev.front,
          };
        });
        setIsDirty(true);

        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        });
      },
      label,
    };
  }

  function handleInsertMediaFromSidebar(filename: string) {
    const token = `[[media:${filename}]]`;
    if (activeEditorRef.current) {
      const targetLabel = activeEditorRef.current.label;
      activeEditorRef.current.insert(token);
      setIsDirty(true);
      setToast({ message: `Referência ${filename} inserida em ${targetLabel}.`, type: "ok" });
      return;
    }

    setDraft((prev) => ({
      ...prev,
      front: prev.front ? `${prev.front} ${token}` : token,
    }));
    setIsDirty(true);
    setToast({ message: `Referência ${filename} inserida na Frente.`, type: "ok" });
  }

  function wrapCodeDelimiter(field: "back" | "front", prefix: string, suffix: string) {
    const textarea = field === "front" ? frontTextareaRef.current : backTextareaRef.current;
    if (!textarea) {
      setDraft((prev) => ({
        ...prev,
        [field]: `${prev[field]}${prefix}${suffix}`,
      }));
      setIsDirty(true);
      return;
    }

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const current = draft[field];
    const selected = current.slice(start, end);
    const nextValue = `${current.slice(0, start)}${prefix}${selected}${suffix}${current.slice(end)}`;
    const nextCursorPos = start + prefix.length + selected.length;

    setDraft((prev) => ({
      ...prev,
      [field]: nextValue,
    }));
    setIsDirty(true);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(nextCursorPos, nextCursorPos);
    });
  }

  function handleCardPointerDown(event: React.PointerEvent<HTMLButtonElement>, card: StudyCard) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    cancelLongPress();
    const startX = event.clientX;
    const startY = event.clientY;
    longPressStartRef.current = { x: startX, y: startY };
    longPressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      setCtxMenu({
        card,
        open: true,
        position: { x: startX, y: startY },
      });
      longPressTimerRef.current = null;
      longPressStartRef.current = null;
    }, LONG_PRESS_MS);
  }

  function handleCardPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!longPressStartRef.current) return;
    const dx = Math.abs(event.clientX - longPressStartRef.current.x);
    const dy = Math.abs(event.clientY - longPressStartRef.current.y);
    if (dx > 8 || dy > 8) {
      cancelLongPress();
    }
  }

  function handleCardContextMenu(event: React.MouseEvent<HTMLButtonElement>, card: StudyCard) {
    event.preventDefault();
    cancelLongPress();
    setCtxMenu({
      card,
      open: true,
      position: { x: event.clientX, y: event.clientY },
    });
  }

  if (!workspace) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-stone-500">
        Carregando workspace local…
      </div>
    );
  }

  const parsedDraftTags = parseTags(draft.tagsInput);
  const isClozeCard = draft.noteType === "cloze" || activeCustomNoteType?.kind === "cloze";

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">
        Editor web Anki gratuito e sem anúncios — como criar cards Anki no navegador com Typst e
        MathJax
      </h1>

      {/* Barra de ferramentas superior (linha única) */}
      <section
        aria-label="Barra de ferramentas do pacote"
        className="flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap rounded-2xl border border-stone-200 bg-white px-3 py-2.5 shadow-xs"
      >
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            disabled={customNoteTypes.length === 0}
            id="btn-new-card"
            onClick={handleCreateCard}
            type="button"
          >
            + Novo card
          </button>

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            disabled={!selectedCard || customNoteTypes.length === 0}
            id="btn-duplicate-card"
            onClick={() => handleDuplicateCard()}
            type="button"
          >
            Duplicar
          </button>

          <button
            className="btn-danger px-3 py-1.5 text-xs"
            disabled={!selectedCard || customNoteTypes.length === 0}
            id="btn-delete-card"
            onClick={() => setDeleteTargetCard(selectedCard)}
            type="button"
          >
            Excluir
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <TypstToggle
            checked={workspace.settings.enableTypst}
            onChange={(checked) => {
              void persist({
                ...workspace,
                settings: {
                  ...workspace.settings,
                  enableTypst: checked,
                },
              });
            }}
          />

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            id="btn-open-typst-config"
            onClick={() => setTypstConfigOpen(true)}
            type="button"
          >
            Configurar Typst
          </button>

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            id="btn-open-preview-css"
            onClick={() => setPreviewCssOpen(true)}
            type="button"
          >
            CSS do preview
          </button>

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            id="btn-open-notetypes"
            onClick={() => setNoteTypesOpen(true)}
            type="button"
          >
            Tipos ({customNoteTypes.length})
          </button>

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            id="btn-open-history"
            onClick={() => setHistoryOpen(true)}
            type="button"
          >
            Histórico ({workspace.history.length})
          </button>

          <button
            className="btn-secondary px-3 py-1.5 text-xs"
            id="btn-open-backup"
            onClick={() => setBackupOpen(true)}
            type="button"
          >
            Backup
          </button>

          <button
            className="btn-primary px-3 py-1.5 text-xs"
            disabled={isExporting || workspace.cards.length === 0 || customNoteTypes.length === 0}
            id="btn-export-apkg"
            onClick={handleExportApkg}
            type="button"
          >
            {isExporting ? "Gerando .apkg…" : `Exportar .apkg (${workspace.cards.length})`}
          </button>
        </div>
      </section>

      {toast ? (
        <div
          className={[
            "rounded-xl border px-4 py-2.5 text-sm font-medium",
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900",
          ].join(" ")}
          role="status"
        >
          {toast.message}
        </div>
      ) : null}

      {customNoteTypes.length === 0 ? (
        <section
          aria-label="Importar tipos de cards"
          className="flex min-h-[26rem] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center shadow-xs"
        >
          <div className="flex flex-col gap-1.5">
            <h2 className="m-0 text-lg font-semibold tracking-tight text-stone-900">
              Envie um arquivo .colpkg para começar
            </h2>
            <p className="m-0 max-w-md text-sm text-stone-600">
              Suba um exemplo de <code className="font-mono">.colpkg</code> (ou{" "}
              <code className="font-mono">.apkg</code>) com seus tipos de cards para habilitar a
              criação e edição.
            </p>
          </div>
          <button
            className="btn-primary px-5 py-2.5 text-sm"
            id="btn-required-import-colpkg"
            onClick={() => setNoteTypesOpen(true)}
            type="button"
          >
            Enviar .colpkg / .apkg
          </button>
        </section>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
          <aside
            aria-label="Cards e biblioteca de mídia"
            className="flex flex-col divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white p-3 shadow-xs lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)]"
          >
            {/* Metade superior: Lista compacta de cards exibindo ID e snippet */}
            <section
              aria-label="Lista de cards criados"
              className="flex min-h-0 flex-1 flex-col gap-2 pb-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Cards ({workspace.cards.length})
                </h2>
                <div className="flex items-center gap-0.5">
                  <button
                    className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
                    id="btn-sidebar-import-types"
                    onClick={() => setNoteTypesOpen(true)}
                    type="button"
                  >
                    + Tipo
                  </button>
                  <button
                    className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-50"
                    onClick={handleCreateCard}
                    type="button"
                  >
                    + Criar
                  </button>
                </div>
              </div>

              <input
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                id="card-search-input"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar cards…"
                type="search"
                value={searchQuery}
              />

              <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0 pr-0.5">
                {filteredCards.length === 0 ? (
                  <li className="rounded-lg border border-dashed border-stone-200 p-3 text-center text-[11px] text-stone-500">
                    Nenhum card encontrado.
                  </li>
                ) : (
                  filteredCards.map((card) => {
                    const isSelected = card.id === selectedCardId;
                    const mathBadge =
                      hasMathJax(card.front, {
                        disableDollarMath: workspace.settings.enableTypst,
                      }) ||
                      hasMathJax(card.back, { disableDollarMath: workspace.settings.enableTypst });
                    const displayId = getCardDisplayId(card);
                    return (
                      <li key={card.id}>
                        <button
                          className={[
                            "flex w-full cursor-pointer select-none flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                            isSelected
                              ? "border-stone-900 bg-stone-900 text-stone-50"
                              : "border-stone-200 bg-stone-50/70 text-stone-900 hover:border-stone-300 hover:bg-white",
                          ].join(" ")}
                          onClick={() => handleSelectCard(card)}
                          onContextMenu={(event) => handleCardContextMenu(event, card)}
                          onPointerCancel={cancelLongPress}
                          onPointerDown={(event) => handleCardPointerDown(event, card)}
                          onPointerLeave={cancelLongPress}
                          onPointerMove={handleCardPointerMove}
                          onPointerUp={cancelLongPress}
                          type="button"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span
                              className={[
                                "font-mono text-[10px] font-semibold tracking-wide",
                                isSelected ? "text-amber-300" : "text-stone-700",
                              ].join(" ")}
                            >
                              ID: {displayId}
                            </span>
                            <div className="flex items-center gap-1">
                              {mathBadge ? (
                                <span
                                  className={[
                                    "rounded px-1 font-mono text-[9px] font-medium",
                                    isSelected
                                      ? "bg-amber-500/20 text-amber-200"
                                      : "bg-amber-50 text-amber-800",
                                  ].join(" ")}
                                >
                                  fx
                                </span>
                              ) : null}
                              <span
                                className={[
                                  "rounded px-1 py-0.2 text-[9px]",
                                  isSelected
                                    ? "bg-stone-700 text-stone-200"
                                    : "bg-stone-200/80 text-stone-600",
                                ].join(" ")}
                              >
                                {getNoteTypeLabel(card.noteType, customNoteTypes)}
                              </span>
                            </div>
                          </div>

                          <span
                            className={[
                              "line-clamp-1 text-[11px] leading-snug",
                              isSelected ? "text-stone-300" : "text-stone-500",
                            ].join(" ")}
                          >
                            {stripSnippet(card.front)}
                          </span>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </section>

            {/* Metade inferior: Biblioteca de arquivos de mídia */}
            <MediaLibraryPane
              media={workspace.media}
              onDeleteMedia={(asset) => void handleDeleteMedia(asset)}
              onInsertMediaRef={handleInsertMediaFromSidebar}
              onRenameMedia={(asset, baseName, filename) =>
                void handleRenameMedia(asset, baseName, filename)
              }
              onUploadMedia={(assets) => void handleUploadMedia(assets)}
            />
          </aside>

          {/* Editor ocupando toda a largura restante, com preview imediatamente abaixo de cada campo */}
          <section className="flex min-w-0 flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Editor do card
                </h2>
                {selectedCard ? (
                  <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-medium text-stone-600">
                    ID: {getCardDisplayId(selectedCard)}
                  </span>
                ) : null}
              </div>
              <div
                aria-label="Modo de edição"
                className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
                role="tablist"
              >
                <button
                  aria-selected={editorMode === "lexical"}
                  className={[
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    editorMode === "lexical"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900",
                  ].join(" ")}
                  id="editor-mode-lexical"
                  onClick={() => setEditorMode("lexical")}
                  role="tab"
                  type="button"
                >
                  Lexical
                </button>
                <button
                  aria-selected={editorMode === "code"}
                  className={[
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    editorMode === "code"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900",
                  ].join(" ")}
                  id="editor-mode-code"
                  onClick={() => setEditorMode("code")}
                  role="tab"
                  type="button"
                >
                  Código
                </button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Baralho</span>
                <input
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                  id="field-deck"
                  onChange={(event) => updateDraft("deck", event.target.value)}
                  placeholder="Ex: Matemática::Álgebra"
                  type="text"
                  value={draft.deck}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">Tipo de nota</span>
                <select
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                  id="field-note-type"
                  onChange={(event) => handleNoteTypeChange(event.target.value)}
                  value={
                    customNoteTypes.some((nt) => nt.id === draft.noteType)
                      ? draft.noteType
                      : (customNoteTypes[0]?.id ?? "")
                  }
                >
                  {customNoteTypes.map((nt) => (
                    <option key={nt.id} value={nt.id}>
                      {nt.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-stone-600">
                  Tags <span className="text-stone-400">(vírgula)</span>
                </span>
                <input
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
                  id="field-tags"
                  onChange={(event) => updateDraft("tagsInput", event.target.value)}
                  placeholder="ex: cálculo, prova-1, mathjax"
                  type="text"
                  value={draft.tagsInput}
                />
              </label>
            </div>

            {activeCustomNoteType ? (
              <div className="flex flex-col gap-6">
                {activeCustomNoteType.fields.map((fieldName, idx) => {
                  const val =
                    draft.fieldValues[fieldName] ??
                    (idx === 0 ? draft.front : idx === 1 ? draft.back : "");
                  return (
                    <div className="flex flex-col gap-2.5" key={fieldName}>
                      {editorMode === "lexical" ? (
                        <LexicalFieldEditor
                          id={`custom-field-${idx}`}
                          label={fieldName}
                          media={workspace.media}
                          onChange={(html) => updateCustomField(fieldName, html, idx)}
                          onEditorFocus={(insert) => {
                            activeEditorRef.current = { insert, label: fieldName };
                          }}
                          placeholder={`Digite o conteúdo para ${fieldName}…`}
                          typstEnabled={workspace.settings.enableTypst}
                          value={val}
                        />
                      ) : (
                        <label className="flex flex-col gap-1.5">
                          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                            {fieldName}
                          </span>
                          <HighlightedTextarea
                            onChange={(e) => updateCustomField(fieldName, e.target.value, idx)}
                            onFocus={(e) =>
                              registerCodeTextarea(fieldName, e.currentTarget, {
                                fieldName,
                                index: idx,
                                kind: "custom",
                              })
                            }
                            placeholder={`Conteúdo para ${fieldName} (suporta HTML, MathJax e Typst)`}
                            rows={idx === 0 ? 4 : 3}
                            value={val}
                          />
                        </label>
                      )}
                      <FieldPreviewBox
                        content={val}
                        isCloze={isClozeCard && idx === 0}
                        label={fieldName}
                        media={workspace.media}
                        typstEnabled={workspace.settings.enableTypst}
                        typstHeader={workspace.settings.typstHeader}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {/* Campo Frente + Preview imediatamente abaixo */}
                <div className="flex flex-col gap-2.5">
                  {editorMode === "lexical" ? (
                    <LexicalFieldEditor
                      id="field-front-lexical"
                      label={isClozeCard ? "Texto (use {{c1::...}})" : "Frente"}
                      media={workspace.media}
                      onChange={(html) => updateDraft("front", html)}
                      onEditorFocus={(insert) => {
                        activeEditorRef.current = {
                          insert,
                          label: isClozeCard ? "Cloze" : "Frente",
                        };
                      }}
                      placeholder="Digite a pergunta ou clique em \(\) / \[\] para inserir MathJax…"
                      typstEnabled={workspace.settings.enableTypst}
                      value={draft.front}
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                          htmlFor="field-front-code"
                        >
                          {isClozeCard ? "Texto (use {{c1::...}})" : "Frente (HTML / LaTeX)"}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            className="toolbar-chip font-mono text-[11px]"
                            onClick={() => wrapCodeDelimiter("front", "\\(", "\\)")}
                            title="Inserir bloco inline MathJax e posicionar o cursor dentro"
                            type="button"
                          >
                            {"\\(\\)"}
                          </button>
                          <button
                            className="toolbar-chip font-mono text-[11px]"
                            onClick={() => wrapCodeDelimiter("front", "\\[", "\\]")}
                            title="Inserir bloco display MathJax e posicionar o cursor dentro"
                            type="button"
                          >
                            {"\\[\\]"}
                          </button>
                          {workspace.settings.enableTypst ? (
                            <>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("front", "$", "$")}
                                title="Inserir fórmula Typst inline ($math$)"
                                type="button"
                              >
                                {"$"}
                              </button>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("front", "$ ", " $")}
                                title="Inserir bloco matemático Typst ($ math $)"
                                type="button"
                              >
                                {"$ $"}
                              </button>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("front", "$$\n", "\n$$")}
                                title="Inserir documento Typst ($$ ... $$)"
                                type="button"
                              >
                                {"$$ $$"}
                              </button>
                            </>
                          ) : null}
                          <button
                            className="toolbar-chip font-mono text-[11px]"
                            onClick={() => wrapCodeDelimiter("front", "{{c1::", "}}")}
                            title="Inserir omissão Cloze e posicionar o cursor dentro"
                            type="button"
                          >
                            Cloze
                          </button>
                        </div>
                      </div>
                      <HighlightedTextarea
                        id="field-front-code"
                        onChange={(event) => updateDraft("front", event.target.value)}
                        onFocus={(event) =>
                          registerCodeTextarea(
                            isClozeCard ? "Cloze" : "Frente",
                            event.currentTarget,
                            {
                              field: "front",
                              kind: "builtin",
                            },
                          )
                        }
                        placeholder="Escreva a pergunta em HTML, MathJax \(...\) ou Typst $$...$$"
                        rows={4}
                        textareaRef={frontTextareaRef}
                        value={draft.front}
                      />
                    </div>
                  )}

                  <FieldPreviewBox
                    content={draft.front}
                    isCloze={isClozeCard}
                    label={isClozeCard ? "Cloze" : "Frente"}
                    media={workspace.media}
                    typstEnabled={workspace.settings.enableTypst}
                    typstHeader={workspace.settings.typstHeader}
                  />
                </div>

                {/* Campo Verso + Preview imediatamente abaixo */}
                <div className="flex flex-col gap-2.5">
                  {editorMode === "lexical" ? (
                    <LexicalFieldEditor
                      id="field-back-lexical"
                      label={isClozeCard ? "Extra" : "Verso"}
                      media={workspace.media}
                      onChange={(html) => updateDraft("back", html)}
                      onEditorFocus={(insert) => {
                        activeEditorRef.current = {
                          insert,
                          label: isClozeCard ? "Extra" : "Verso",
                        };
                      }}
                      placeholder="Digite a resposta ou clique em \(\) / \[\] para inserir MathJax…"
                      typstEnabled={workspace.settings.enableTypst}
                      value={draft.back}
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                          htmlFor="field-back-code"
                        >
                          {isClozeCard ? "Extra (HTML / LaTeX)" : "Verso (HTML / LaTeX)"}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            className="toolbar-chip font-mono text-[11px]"
                            onClick={() => wrapCodeDelimiter("back", "\\(", "\\)")}
                            title="Inserir bloco inline MathJax e posicionar o cursor dentro"
                            type="button"
                          >
                            {"\\(\\)"}
                          </button>
                          <button
                            className="toolbar-chip font-mono text-[11px]"
                            onClick={() => wrapCodeDelimiter("back", "\\[", "\\]")}
                            title="Inserir bloco display MathJax e posicionar o cursor dentro"
                            type="button"
                          >
                            {"\\[\\]"}
                          </button>
                          {workspace.settings.enableTypst ? (
                            <>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("back", "$", "$")}
                                title="Inserir fórmula Typst inline ($math$)"
                                type="button"
                              >
                                {"$"}
                              </button>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("back", "$ ", " $")}
                                title="Inserir bloco matemático Typst ($ math $)"
                                type="button"
                              >
                                {"$ $"}
                              </button>
                              <button
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                                onClick={() => wrapCodeDelimiter("back", "$$\n", "\n$$")}
                                title="Inserir documento Typst ($$ ... $$)"
                                type="button"
                              >
                                {"$$ $$"}
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                      <HighlightedTextarea
                        id="field-back-code"
                        onChange={(event) => updateDraft("back", event.target.value)}
                        onFocus={(event) =>
                          registerCodeTextarea(
                            isClozeCard ? "Extra" : "Verso",
                            event.currentTarget,
                            {
                              field: "back",
                              kind: "builtin",
                            },
                          )
                        }
                        placeholder="Escreva a resposta, $math$, $ math $ ou documento $$ ... $$"
                        rows={5}
                        textareaRef={backTextareaRef}
                        value={draft.back}
                      />
                    </div>
                  )}

                  <FieldPreviewBox
                    content={draft.back}
                    label={isClozeCard ? "Extra" : "Verso"}
                    media={workspace.media}
                    typstEnabled={workspace.settings.enableTypst}
                    typstHeader={workspace.settings.typstHeader}
                  />
                </div>
              </div>
            )}

            {parsedDraftTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                {parsedDraftTags.map((tag) => (
                  <span
                    className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-stone-600"
                    key={tag}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Footer do card do editor */}
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
              <span
                className={[
                  "rounded-md px-2.5 py-1 text-xs font-medium",
                  isDirty ? "bg-amber-50 text-amber-800" : "bg-stone-100 text-stone-600",
                ].join(" ")}
              >
                {isDirty ? "Salvando automaticamente…" : "Salvo automaticamente no IndexedDB"}
              </span>

              <button
                className="btn-primary px-4 py-2 text-xs"
                id="btn-save-card"
                onClick={handleSaveCard}
                type="button"
              >
                Salvar revisão no histórico
              </button>
            </footer>
          </section>
        </div>
      )}

      {/* Guia rápido e perguntas frequentes (SEO + ajuda discreta) */}
      <section
        aria-label="Guia rápido e perguntas frequentes"
        className="rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-xs"
      >
        <h2 className="m-0 mb-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Guia rápido — Editor Web Anki gratuito e sem anúncios
        </h2>
        <div className="divide-y divide-stone-100 text-sm text-stone-700">
          <details className="py-2.5">
            <summary className="cursor-pointer font-medium text-stone-900">
              Como criar cards Anki no navegador?
            </summary>
            <p className="m-0 mt-1.5 text-xs leading-relaxed text-stone-600">
              Importe seus tipos de cards de um arquivo <code>.colpkg</code> ou <code>.apkg</code> e
              use o editor visual <strong>Lexical</strong> ou o modo <strong>Código</strong> para
              criar e organizar os cards. Tudo é salvo automaticamente no IndexedDB do seu navegador
              e exportado direto em <code>.apkg</code>.
            </p>
          </details>
          <details className="py-2.5">
            <summary className="cursor-pointer font-medium text-stone-900">
              Como usar Typst no Anki?
            </summary>
            <p className="m-0 mt-1.5 text-xs leading-relaxed text-stone-600">
              Habilite o botão <strong>Typst</strong> na barra superior e escreva fórmulas inline ou
              documentos completos entre <code>$$ ... $$</code>. O editor já traz <code>lilaq</code>
              , <code>cetz</code> e <code>cetz-plot</code> configuráveis e converte tudo em{" "}
              <strong>SVG</strong> embutido compatível com qualquer versão do Anki.
            </p>
          </details>
          <details className="py-2.5">
            <summary className="cursor-pointer font-medium text-stone-900">
              Este editor Anki é realmente gratuito, sem anúncios e privado?
            </summary>
            <p className="m-0 mt-1.5 text-xs leading-relaxed text-stone-600">
              Sim: 100% gratuito, sem anúncios, sem login e sem enviar seus cards para servidores
              externos. Você também pode anexar imagens, GIFs e vídeos com CSS personalizado (
              <code>[[media:arquivo | width: 240px]]</code>) e fazer backup em JSON quando quiser.
            </p>
          </details>
        </div>
      </section>

      {/* Menu flutuante ao segurar / botão direito no card */}
      <CardContextMenu
        cardLabel={ctxMenu.card ? stripSnippet(ctxMenu.card.front) : ""}
        onClose={() => setCtxMenu({ card: null, open: false, position: null })}
        onDelete={() => {
          if (ctxMenu.card) setDeleteTargetCard(ctxMenu.card);
        }}
        onDuplicate={() => {
          if (ctxMenu.card) void handleDuplicateCard(ctxMenu.card);
        }}
        open={ctxMenu.open}
        position={ctxMenu.position}
      />

      {/* Modais com @floating-ui/react */}
      <TypstConfigModal
        onOpenChange={setTypstConfigOpen}
        onSaveHeader={(header) => void handleSaveTypstHeader(header)}
        open={typstConfigOpen}
        typstHeader={workspace.settings.typstHeader}
      />

      <PreviewCssModal
        onOpenChange={setPreviewCssOpen}
        onSaveCss={(css) => void handleSavePreviewCss(css)}
        open={previewCssOpen}
        previewCss={workspace.settings.previewCss}
      />

      <NoteTypesModal
        noteTypes={customNoteTypes}
        onAddNoteTypes={(types) => void handleAddNoteTypes(types)}
        onDeleteNoteType={(id) => void handleDeleteNoteType(id)}
        onOpenChange={setNoteTypesOpen}
        open={noteTypesOpen}
      />

      <HistoryModal
        customNoteTypes={customNoteTypes}
        history={workspace.history}
        onOpenChange={setHistoryOpen}
        onRestore={handleRestoreRevision}
        open={historyOpen}
        selectedCardId={selectedCardId}
      />

      <BackupModal
        onBackupExported={handleBackupExported}
        onClearAll={handleClearAll}
        onOpenChange={setBackupOpen}
        onResetSamples={handleResetSamples}
        onRestoreBackup={handleRestoreBackup}
        open={backupOpen}
        workspace={workspace}
      />

      <Modal
        description="O card será removido da lista atual. Revisões já salvas permanecem no histórico para restauração."
        onOpenChange={(open) => {
          if (!open) setDeleteTargetCard(null);
        }}
        open={deleteTargetCard !== null}
        size="sm"
        title="Excluir card"
      >
        <div className="flex flex-col gap-5">
          <p className="m-0 max-h-32 overflow-y-auto break-words [overflow-wrap:anywhere] rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700">
            {deleteTargetCard ? truncateSnippet(deleteTargetCard.front) : ""}
          </p>
          <div className="flex justify-end gap-2">
            <button
              className="btn-secondary"
              onClick={() => setDeleteTargetCard(null)}
              type="button"
            >
              Cancelar
            </button>
            <button className="btn-danger" onClick={handleConfirmDelete} type="button">
              Confirmar exclusão
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
