import localforage from "localforage";
import { DEFAULT_TYPST_HEADER, type WorkspaceData, WorkspaceDataSchema } from "./schemas";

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
  return {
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
