import localforage from "localforage";
import {
  DEFAULT_TYPST_HEADER,
  type CardRevision,
  type StudyCard,
  type WorkspaceData,
  WorkspaceDataSchema,
} from "./schemas";

const STORAGE_KEY = "workspace_v1";

const store = localforage.createInstance({
  name: "anki-package-creator",
  storeName: "workspace",
  description: "Persistência local de cards, histórico e configurações do Anki Package Creator",
});

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createSeedWorkspace(): WorkspaceData {
  const now = new Date().toISOString();

  const cards: StudyCard[] = [
    {
      id: "seed-card-bhaskara",
      deck: "Matemática::Álgebra",
      noteType: "basic",
      front: "Qual é a fórmula de Bhaskara para resolver \\(ax^2 + bx + c = 0\\)?",
      back: "As raízes são dadas por:\n\\[x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\\]\nOnde \\(\\Delta = b^2 - 4ac\\) é o discriminante.",
      tags: ["matemática", "álgebra", "mathjax"],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "seed-card-euler",
      deck: "Matemática::Cálculo",
      noteType: "basic_reversed",
      front: "Enuncie a Identidade de Euler.",
      back: "$$e^{i\\pi} + 1 = 0$$\nRelaciona as cinco constantes fundamentais: \\(e\\), \\(i\\), \\(\\pi\\), \\(1\\) e \\(0\\).",
      tags: ["cálculo", "complexos", "mathjax"],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "seed-card-cloze",
      deck: "Física::Mecânica",
      noteType: "cloze",
      front:
        "Segundo a segunda lei de Newton, a força resultante é igual ao {{c1::produto da massa pela aceleração}}, ou seja, {{c2::\\(F = m \\cdot a\\)}}.",
      back: "Unidade no SI: <b>Newton (N)</b> = \\(1\\,\\text{kg}\\cdot\\text{m/s}^2\\).",
      tags: ["física", "cloze", "newton"],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const history: CardRevision[] = cards.map((card) => ({
    id: `seed-rev-${card.id}`,
    cardId: card.id,
    action: "created",
    timestamp: now,
    snapshot: {
      deck: card.deck,
      noteType: card.noteType,
      front: card.front,
      back: card.back,
      tags: [...card.tags],
    },
  }));

  return {
    version: 1,
    cards,
    history,
    noteTypes: [],
    media: [],
    settings: {
      packageName: "anki-package-creator",
      defaultDeck: "Matemática::Álgebra",
      lastBackupAt: null,
      enableTypst: false,
      typstHeader: DEFAULT_TYPST_HEADER,
      previewCss: "",
    },
  };
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  try {
    const raw = await store.getItem<unknown>(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedWorkspace();
      await store.setItem(STORAGE_KEY, seed);
      return seed;
    }

    const parsed = WorkspaceDataSchema.safeParse(raw);
    if (parsed.success) {
      return parsed.data;
    }

    const seed = createSeedWorkspace();
    await store.setItem(STORAGE_KEY, seed);
    return seed;
  } catch {
    return createSeedWorkspace();
  }
}

export async function saveWorkspace(data: WorkspaceData): Promise<void> {
  const validated = WorkspaceDataSchema.parse(data);
  await store.setItem(STORAGE_KEY, validated);
}

export async function clearWorkspaceStorage(): Promise<void> {
  await store.removeItem(STORAGE_KEY);
}
