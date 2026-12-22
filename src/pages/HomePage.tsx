import { useEffect, useMemo, useRef, useState } from "react";

import { BackupModal } from "../components/BackupModal";
import { CardContextMenu } from "../components/CardContextMenu";
import { FieldPreviewBox } from "../components/FieldPreviewBox";
import { HighlightedTextarea } from "../components/HighlightedTextarea";
import { HistoryModal } from "../components/HistoryModal";
import { LexicalFieldEditor } from "../components/LexicalFieldEditor";
import { MediaLibraryPane } from "../components/MediaLibraryPane";
import { Modal } from "../components/Modal";
import { NoteTypesModal } from "../components/NoteTypesModal";
import { PreviewCssModal } from "../components/PreviewCssModal";
import { TypstConfigModal } from "../components/TypstConfigModal";
import { TypstToggle } from "../components/TypstToggle";
import { exportCardsToApkg } from "../lib/apkg";
import { hasMathJax } from "../lib/mathjax";
import { deleteMediaBytes } from "../lib/mediaStorage";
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
} from "../lib/schemas";
import { usePageSeo } from "../lib/seo";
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
  fieldValues: Record<string, string>;
  tagsInput: string;
}

type EditorMode = "code" | "lexical";

const LONG_PRESS_MS = 450;

function cardToDraft(card: StudyCard): DraftState {
  return {
    deck: card.deck,
    noteType: card.noteType,
    front: card.front,
    back: card.back,
    fieldValues: card.fieldValues ? { ...card.fieldValues } : {},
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
    title: "Editor Web Anki Gratuito e Sem Anúncios — Criar Cards com Typst e MathJax",
    description:
      "Como criar cards Anki no navegador de graça e sem anúncios: editor web com preview em tempo real, MathJax, Typst em SVG (Lilaq, CeTZ), imagens, vídeos e exportação .apkg.",
    canonicalPath: "/",
  });

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState>({
    deck: "Matemática::Álgebra",
    noteType: "basic",
    front: "",
    back: "",
    fieldValues: {},
    tagsInput: "",
  });
  const [editorMode, setEditorMode] = useState<EditorMode>("lexical");
  const [searchQuery, setSearchQuery] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "error"; message: string } | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [noteTypesOpen, setNoteTypesOpen] = useState(false);
  const [typstConfigOpen, setTypstConfigOpen] = useState(false);
  const [previewCssOpen, setPreviewCssOpen] = useState(false);
  const [deleteTargetCard, setDeleteTargetCard] = useState<StudyCard | null>(null);

  // Floating context menu state (long-press / right-click on card list item)
  const [ctxMenu, setCtxMenu] = useState<{
    open: boolean;
    card: StudyCard | null;
    position: { x: number; y: number } | null;
  }>({ open: false, card: null, position: null });

  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  const frontTextareaRef = useRef<HTMLTextAreaElement>(null);
  const backTextareaRef = useRef<HTMLTextAreaElement>(null);
  const activeEditorRef = useRef<{
    label: string;
    insert: (text: string) => void;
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
      front: index === 0 ? value : prev.front,
      back: index === 1 ? value : prev.back,
      fieldValues: {
        ...prev.fieldValues,
        [fieldName]: value,
      },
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
        noteType: nextType,
        fieldValues: nextFields,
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
      id: createId(),
      deck: workspace.settings.defaultDeck || "Geral",
      noteType: defaultNoteType,
      front: "",
      back: "",
      fieldValues: {},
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
        fieldValues: {},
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
    const fieldValues = activeCustomNoteType ? { ...draft.fieldValues } : undefined;

    if (!selectedCard) {
      const created: StudyCard = {
        id: createId(),
        deck: normalizedDeck,
        noteType: draft.noteType,
        front: draft.front,
        back: draft.back,
        fieldValues,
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
          fieldValues,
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
      fieldValues,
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
        fieldValues,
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
        deck: normalizedDeck,
        noteType: draft.noteType,
        front: draft.front,
        back: draft.back,
        fieldValues,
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
          type: "error",
          message: err instanceof Error ? err.message : "Erro ao salvar automaticamente.",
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
      id: createId(),
      deck: isCurrentDraft ? draft.deck.trim() || target.deck : target.deck,
      noteType: isCurrentDraft ? draft.noteType : target.noteType,
      front: isCurrentDraft ? draft.front : target.front,
      back: isCurrentDraft ? draft.back : target.back,
      fieldValues: isCurrentDraft ? { ...draft.fieldValues } : target.fieldValues,
      tags: isCurrentDraft ? parseTags(draft.tagsInput) : [...target.tags],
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
        fieldValues: copy.fieldValues,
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
    if (!workspace || !deleteTargetCard) return;
    const remaining = workspace.cards.filter((card) => card.id !== deleteTargetCard.id);

    if (deleteTargetCard.id === selectedCardId) {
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
              fieldValues: {},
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
          deck: revision.snapshot.deck,
          noteType: revision.snapshot.noteType,
          front: revision.snapshot.front,
          back: revision.snapshot.back,
          fieldValues: revision.snapshot.fieldValues,
          tags: [...revision.snapshot.tags],
          updatedAt: now,
        }
      : {
          id: revision.cardId,
          deck: revision.snapshot.deck,
          noteType: revision.snapshot.noteType,
          front: revision.snapshot.front,
          back: revision.snapshot.back,
          fieldValues: revision.snapshot.fieldValues,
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
        fieldValues: restoredCard.fieldValues,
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
        noteTypes: nextTypes,
        cards: nextCards,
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
                  deck: draft.deck.trim() || card.deck,
                  noteType: draft.noteType,
                  front: draft.front,
                  back: draft.back,
                  fieldValues: activeCustomNoteType ? { ...draft.fieldValues } : card.fieldValues,
                  tags: parseTags(draft.tagsInput),
                }
              : card,
          )
        : workspace.cards;

    setIsExporting(true);
    try {
      await exportCardsToApkg(cardsToExport, workspace.settings.packageName, workspace.noteTypes, {
        enableTypst: workspace.settings.enableTypst,
        typstHeader: workspace.settings.typstHeader,
        media: workspace.media,
      });
      setToast({
        type: "ok",
        message: `Pacote .apkg exportado com ${cardsToExport.length} card(s).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar pacote .apkg.";
      setToast({
        type: "error",
        message: msg,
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
        version: 1,
        cards: mergedCards,
        history: Array.from(historyById.values()),
        noteTypes: Array.from(typesById.values()),
        media: Array.from(mediaById.values()),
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
      noteTypes: [],
      media: [],
      settings: {
        packageName: "anki-package-creator",
        defaultDeck: "Geral",
        lastBackupAt: null,
        enableTypst: false,
        typstHeader: DEFAULT_TYPST_HEADER,
        previewCss: "",
      },
    };
    setSelectedCardId(null);
    setDraft({
      deck: "Geral",
      noteType: "basic",
      front: "",
      back: "",
      fieldValues: {},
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
      front: replaceInStr(card.front),
      back: replaceInStr(card.back),
      fieldValues: card.fieldValues
        ? Object.fromEntries(Object.entries(card.fieldValues).map(([k, v]) => [k, replaceInStr(v)]))
        : card.fieldValues,
    }));

    setDraft((prev) => ({
      ...prev,
      front: replaceInStr(prev.front),
      back: replaceInStr(prev.back),
      fieldValues: Object.fromEntries(
        Object.entries(prev.fieldValues).map(([k, v]) => [k, replaceInStr(v)]),
      ),
    }));

    await persist(
      {
        ...workspace,
        media: nextMedia,
        cards: nextCards,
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
      | { kind: "builtin"; field: "front" | "back" }
      | { kind: "custom"; fieldName: string; index: number },
  ) {
    activeEditorRef.current = {
      label,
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
            front: target.index === 0 ? nextValue : prev.front,
            back: target.index === 1 ? nextValue : prev.back,
            fieldValues: {
              ...prev.fieldValues,
              [target.fieldName]: nextValue,
            },
          };
        });
        setIsDirty(true);

        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(nextCursorPos, nextCursorPos);
        });
      },
    };
  }

  function handleInsertMediaFromSidebar(filename: string) {
    const token = `[[media:${filename}]]`;
    if (activeEditorRef.current) {
      const targetLabel = activeEditorRef.current.label;
      activeEditorRef.current.insert(token);
      setIsDirty(true);
      setToast({ type: "ok", message: `Referência ${filename} inserida em ${targetLabel}.` });
      return;
    }

    setDraft((prev) => ({
      ...prev,
      front: prev.front ? `${prev.front} ${token}` : token,
    }));
    setIsDirty(true);
    setToast({ type: "ok", message: `Referência ${filename} inserida na Frente.` });
  }

  function wrapCodeDelimiter(field: "front" | "back", prefix: string, suffix: string) {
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
        open: true,
        card,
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
      open: true,
      card,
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
            id="btn-new-card"
            type="button"
            disabled={customNoteTypes.length === 0}
            onClick={handleCreateCard}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            + Novo card
          </button>

          <button
            id="btn-duplicate-card"
            type="button"
            disabled={!selectedCard || customNoteTypes.length === 0}
            onClick={() => handleDuplicateCard()}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Duplicar
          </button>

          <button
            id="btn-delete-card"
            type="button"
            disabled={!selectedCard || customNoteTypes.length === 0}
            onClick={() => setDeleteTargetCard(selectedCard)}
            className="btn-danger px-3 py-1.5 text-xs"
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
            id="btn-open-typst-config"
            type="button"
            onClick={() => setTypstConfigOpen(true)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Configurar Typst
          </button>

          <button
            id="btn-open-preview-css"
            type="button"
            onClick={() => setPreviewCssOpen(true)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            CSS do preview
          </button>

          <button
            id="btn-open-notetypes"
            type="button"
            onClick={() => setNoteTypesOpen(true)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Tipos ({customNoteTypes.length})
          </button>

          <button
            id="btn-open-history"
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Histórico ({workspace.history.length})
          </button>

          <button
            id="btn-open-backup"
            type="button"
            onClick={() => setBackupOpen(true)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Backup
          </button>

          <button
            id="btn-export-apkg"
            type="button"
            disabled={isExporting || workspace.cards.length === 0 || customNoteTypes.length === 0}
            onClick={handleExportApkg}
            className="btn-primary px-3 py-1.5 text-xs"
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
            id="btn-required-import-colpkg"
            type="button"
            onClick={() => setNoteTypesOpen(true)}
            className="btn-primary px-5 py-2.5 text-sm"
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
                    id="btn-sidebar-import-types"
                    type="button"
                    onClick={() => setNoteTypesOpen(true)}
                    className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
                  >
                    + Tipo
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateCard}
                    className="cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-50"
                  >
                    + Criar
                  </button>
                </div>
              </div>

              <input
                id="card-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar cards…"
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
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
                          type="button"
                          onClick={() => handleSelectCard(card)}
                          onPointerDown={(event) => handleCardPointerDown(event, card)}
                          onPointerMove={handleCardPointerMove}
                          onPointerUp={cancelLongPress}
                          onPointerLeave={cancelLongPress}
                          onPointerCancel={cancelLongPress}
                          onContextMenu={(event) => handleCardContextMenu(event, card)}
                          className={[
                            "flex w-full cursor-pointer select-none flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                            isSelected
                              ? "border-stone-900 bg-stone-900 text-stone-50"
                              : "border-stone-200 bg-stone-50/70 text-stone-900 hover:border-stone-300 hover:bg-white",
                          ].join(" ")}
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
              onUploadMedia={(assets) => void handleUploadMedia(assets)}
              onRenameMedia={(asset, baseName, filename) =>
                void handleRenameMedia(asset, baseName, filename)
              }
              onDeleteMedia={(asset) => void handleDeleteMedia(asset)}
              onInsertMediaRef={handleInsertMediaFromSidebar}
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
                role="tablist"
                aria-label="Modo de edição"
                className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5"
              >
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
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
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
                  value={
                    customNoteTypes.some((nt) => nt.id === draft.noteType)
                      ? draft.noteType
                      : (customNoteTypes[0]?.id ?? "")
                  }
                  onChange={(event) => handleNoteTypeChange(event.target.value)}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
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
                  id="field-tags"
                  type="text"
                  value={draft.tagsInput}
                  onChange={(event) => updateDraft("tagsInput", event.target.value)}
                  placeholder="ex: cálculo, prova-1, mathjax"
                  className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none transition-colors focus:border-stone-400 focus:bg-white"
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
                    <div key={fieldName} className="flex flex-col gap-2.5">
                      {editorMode === "lexical" ? (
                        <LexicalFieldEditor
                          id={`custom-field-${idx}`}
                          label={fieldName}
                          value={val}
                          typstEnabled={workspace.settings.enableTypst}
                          media={workspace.media}
                          placeholder={`Digite o conteúdo para ${fieldName}…`}
                          onChange={(html) => updateCustomField(fieldName, html, idx)}
                          onEditorFocus={(insert) => {
                            activeEditorRef.current = { label: fieldName, insert };
                          }}
                        />
                      ) : (
                        <label className="flex flex-col gap-1.5">
                          <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                            {fieldName}
                          </span>
                          <HighlightedTextarea
                            value={val}
                            onChange={(e) => updateCustomField(fieldName, e.target.value, idx)}
                            onFocus={(e) =>
                              registerCodeTextarea(fieldName, e.currentTarget, {
                                kind: "custom",
                                fieldName,
                                index: idx,
                              })
                            }
                            rows={idx === 0 ? 4 : 3}
                            placeholder={`Conteúdo para ${fieldName} (suporta HTML, MathJax e Typst)`}
                          />
                        </label>
                      )}
                      <FieldPreviewBox
                        label={fieldName}
                        content={val}
                        isCloze={isClozeCard && idx === 0}
                        typstEnabled={workspace.settings.enableTypst}
                        typstHeader={workspace.settings.typstHeader}
                        media={workspace.media}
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
                      value={draft.front}
                      typstEnabled={workspace.settings.enableTypst}
                      media={workspace.media}
                      placeholder="Digite a pergunta ou clique em \(\) / \[\] para inserir MathJax…"
                      onChange={(html) => updateDraft("front", html)}
                      onEditorFocus={(insert) => {
                        activeEditorRef.current = {
                          label: isClozeCard ? "Cloze" : "Frente",
                          insert,
                        };
                      }}
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="field-front-code"
                          className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                        >
                          {isClozeCard ? "Texto (use {{c1::...}})" : "Frente (HTML / LaTeX)"}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Inserir bloco inline MathJax e posicionar o cursor dentro"
                            onClick={() => wrapCodeDelimiter("front", "\\(", "\\)")}
                            className="toolbar-chip font-mono text-[11px]"
                          >
                            {"\\(\\)"}
                          </button>
                          <button
                            type="button"
                            title="Inserir bloco display MathJax e posicionar o cursor dentro"
                            onClick={() => wrapCodeDelimiter("front", "\\[", "\\]")}
                            className="toolbar-chip font-mono text-[11px]"
                          >
                            {"\\[\\]"}
                          </button>
                          {workspace.settings.enableTypst ? (
                            <>
                              <button
                                type="button"
                                title="Inserir fórmula Typst inline ($math$)"
                                onClick={() => wrapCodeDelimiter("front", "$", "$")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$"}
                              </button>
                              <button
                                type="button"
                                title="Inserir bloco matemático Typst ($ math $)"
                                onClick={() => wrapCodeDelimiter("front", "$ ", " $")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$ $"}
                              </button>
                              <button
                                type="button"
                                title="Inserir documento Typst ($$ ... $$)"
                                onClick={() => wrapCodeDelimiter("front", "$$\n", "\n$$")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$$ $$"}
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            title="Inserir omissão Cloze e posicionar o cursor dentro"
                            onClick={() => wrapCodeDelimiter("front", "{{c1::", "}}")}
                            className="toolbar-chip font-mono text-[11px]"
                          >
                            Cloze
                          </button>
                        </div>
                      </div>
                      <HighlightedTextarea
                        textareaRef={frontTextareaRef}
                        id="field-front-code"
                        value={draft.front}
                        onChange={(event) => updateDraft("front", event.target.value)}
                        onFocus={(event) =>
                          registerCodeTextarea(
                            isClozeCard ? "Cloze" : "Frente",
                            event.currentTarget,
                            {
                              kind: "builtin",
                              field: "front",
                            },
                          )
                        }
                        rows={4}
                        placeholder="Escreva a pergunta em HTML, MathJax \(...\) ou Typst $$...$$"
                      />
                    </div>
                  )}

                  <FieldPreviewBox
                    label={isClozeCard ? "Cloze" : "Frente"}
                    content={draft.front}
                    isCloze={isClozeCard}
                    typstEnabled={workspace.settings.enableTypst}
                    typstHeader={workspace.settings.typstHeader}
                    media={workspace.media}
                  />
                </div>

                {/* Campo Verso + Preview imediatamente abaixo */}
                <div className="flex flex-col gap-2.5">
                  {editorMode === "lexical" ? (
                    <LexicalFieldEditor
                      id="field-back-lexical"
                      label={isClozeCard ? "Extra" : "Verso"}
                      value={draft.back}
                      typstEnabled={workspace.settings.enableTypst}
                      media={workspace.media}
                      placeholder="Digite a resposta ou clique em \(\) / \[\] para inserir MathJax…"
                      onChange={(html) => updateDraft("back", html)}
                      onEditorFocus={(insert) => {
                        activeEditorRef.current = {
                          label: isClozeCard ? "Extra" : "Verso",
                          insert,
                        };
                      }}
                    />
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="field-back-code"
                          className="text-xs font-semibold uppercase tracking-wide text-stone-500"
                        >
                          {isClozeCard ? "Extra (HTML / LaTeX)" : "Verso (HTML / LaTeX)"}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Inserir bloco inline MathJax e posicionar o cursor dentro"
                            onClick={() => wrapCodeDelimiter("back", "\\(", "\\)")}
                            className="toolbar-chip font-mono text-[11px]"
                          >
                            {"\\(\\)"}
                          </button>
                          <button
                            type="button"
                            title="Inserir bloco display MathJax e posicionar o cursor dentro"
                            onClick={() => wrapCodeDelimiter("back", "\\[", "\\]")}
                            className="toolbar-chip font-mono text-[11px]"
                          >
                            {"\\[\\]"}
                          </button>
                          {workspace.settings.enableTypst ? (
                            <>
                              <button
                                type="button"
                                title="Inserir fórmula Typst inline ($math$)"
                                onClick={() => wrapCodeDelimiter("back", "$", "$")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$"}
                              </button>
                              <button
                                type="button"
                                title="Inserir bloco matemático Typst ($ math $)"
                                onClick={() => wrapCodeDelimiter("back", "$ ", " $")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$ $"}
                              </button>
                              <button
                                type="button"
                                title="Inserir documento Typst ($$ ... $$)"
                                onClick={() => wrapCodeDelimiter("back", "$$\n", "\n$$")}
                                className="toolbar-chip font-mono text-[11px] text-teal-800 hover:bg-teal-50"
                              >
                                {"$$ $$"}
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                      <HighlightedTextarea
                        textareaRef={backTextareaRef}
                        id="field-back-code"
                        value={draft.back}
                        onChange={(event) => updateDraft("back", event.target.value)}
                        onFocus={(event) =>
                          registerCodeTextarea(
                            isClozeCard ? "Extra" : "Verso",
                            event.currentTarget,
                            {
                              kind: "builtin",
                              field: "back",
                            },
                          )
                        }
                        rows={5}
                        placeholder="Escreva a resposta, $math$, $ math $ ou documento $$ ... $$"
                      />
                    </div>
                  )}

                  <FieldPreviewBox
                    label={isClozeCard ? "Extra" : "Verso"}
                    content={draft.back}
                    typstEnabled={workspace.settings.enableTypst}
                    typstHeader={workspace.settings.typstHeader}
                    media={workspace.media}
                  />
                </div>
              </div>
            )}

            {parsedDraftTags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                {parsedDraftTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-stone-600"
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
                id="btn-save-card"
                type="button"
                onClick={handleSaveCard}
                className="btn-primary px-4 py-2 text-xs"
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
        open={ctxMenu.open}
        position={ctxMenu.position}
        cardLabel={ctxMenu.card ? stripSnippet(ctxMenu.card.front) : ""}
        onClose={() => setCtxMenu({ open: false, card: null, position: null })}
        onDuplicate={() => {
          if (ctxMenu.card) void handleDuplicateCard(ctxMenu.card);
        }}
        onDelete={() => {
          if (ctxMenu.card) setDeleteTargetCard(ctxMenu.card);
        }}
      />

      {/* Modais com @floating-ui/react */}
      <TypstConfigModal
        open={typstConfigOpen}
        onOpenChange={setTypstConfigOpen}
        typstHeader={workspace.settings.typstHeader}
        onSaveHeader={(header) => void handleSaveTypstHeader(header)}
      />

      <PreviewCssModal
        open={previewCssOpen}
        onOpenChange={setPreviewCssOpen}
        previewCss={workspace.settings.previewCss}
        onSaveCss={(css) => void handleSavePreviewCss(css)}
      />

      <NoteTypesModal
        open={noteTypesOpen}
        onOpenChange={setNoteTypesOpen}
        noteTypes={customNoteTypes}
        onAddNoteTypes={(types) => void handleAddNoteTypes(types)}
        onDeleteNoteType={(id) => void handleDeleteNoteType(id)}
      />

      <HistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        history={workspace.history}
        customNoteTypes={customNoteTypes}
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
        open={deleteTargetCard !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetCard(null);
        }}
        title="Excluir card"
        description="O card será removido da lista atual. Revisões já salvas permanecem no histórico para restauração."
        size="sm"
      >
        <div className="flex flex-col gap-5">
          <p className="m-0 max-h-32 overflow-y-auto break-words [overflow-wrap:anywhere] rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700">
            {deleteTargetCard ? truncateSnippet(deleteTargetCard.front) : ""}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTargetCard(null)}
              className="btn-secondary"
            >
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
