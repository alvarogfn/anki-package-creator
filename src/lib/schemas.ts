import { z } from "zod";

export const CardNoteTypeSchema = z.enum(["basic", "basic_reversed", "cloze"]);
export type CardNoteType = z.infer<typeof CardNoteTypeSchema>;

export const CardSchema = z.object({
  id: z.string().min(1),
  deck: z.string().min(1).max(120),
  noteType: CardNoteTypeSchema,
  front: z.string(),
  back: z.string(),
  tags: z.array(z.string().trim().min(1).max(40)),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type StudyCard = z.infer<typeof CardSchema>;

export const CardRevisionActionSchema = z.enum(["created", "updated", "restored", "imported"]);
export type CardRevisionAction = z.infer<typeof CardRevisionActionSchema>;

export const CardRevisionSchema = z.object({
  id: z.string().min(1),
  cardId: z.string().min(1),
  action: CardRevisionActionSchema,
  timestamp: z.string().datetime(),
  snapshot: z.object({
    deck: z.string().min(1),
    noteType: CardNoteTypeSchema,
    front: z.string(),
    back: z.string(),
    tags: z.array(z.string()),
  }),
});
export type CardRevision = z.infer<typeof CardRevisionSchema>;

export const DeckSettingsSchema = z.object({
  packageName: z.string().min(1).max(80),
  defaultDeck: z.string().min(1).max(120),
  lastBackupAt: z.string().datetime().nullable(),
});
export type DeckSettings = z.infer<typeof DeckSettingsSchema>;

export const WorkspaceDataSchema = z.object({
  version: z.literal(1),
  cards: z.array(CardSchema),
  history: z.array(CardRevisionSchema),
  settings: DeckSettingsSchema,
});
export type WorkspaceData = z.infer<typeof WorkspaceDataSchema>;

export const BackupPayloadSchema = z.object({
  app: z.literal("anki-package-creator"),
  exportedAt: z.string().datetime(),
  version: z.literal(1),
  data: WorkspaceDataSchema,
});
export type BackupPayload = z.infer<typeof BackupPayloadSchema>;

export const NOTE_TYPE_LABELS: Record<CardNoteType, string> = {
  basic: "Básico",
  basic_reversed: "Básico + Invertido",
  cloze: "Omissão (Cloze)",
};

export const REVISION_ACTION_LABELS: Record<CardRevisionAction, string> = {
  created: "Criado",
  updated: "Editado",
  restored: "Restaurado",
  imported: "Importado",
};
