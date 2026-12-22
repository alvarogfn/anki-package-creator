import { z } from "zod";

export const DEFAULT_TYPST_HEADER = `#set page(width: auto, height: auto, margin: 0.35em, fill: none)
#set text(size: 11pt)

#import "@preview/lilaq:0.6.0" as lq
#import "@preview/cetz:0.5.2"
#import "@preview/cetz-plot:0.1.4": plot, chart`;

export const BuiltinNoteTypeSchema = z.enum(["basic", "basic_reversed", "cloze"]);
export type BuiltinNoteType = z.infer<typeof BuiltinNoteTypeSchema>;

export const CardNoteTypeSchema = z.string().min(1);
export type CardNoteType = z.infer<typeof CardNoteTypeSchema>;

export const NoteTypeTemplateSchema = z.object({
  answerFormat: z.string(),
  name: z.string().min(1),
  questionFormat: z.string(),
});
export type NoteTypeTemplate = z.infer<typeof NoteTypeTemplateSchema>;

export const CustomNoteTypeSchema = z.object({
  ankiId: z.string().optional(),
  createdAt: z.string().datetime(),
  css: z.string(),
  fields: z.array(z.string().min(1)).min(1),
  id: z.string().min(1),
  kind: z.enum(["normal", "cloze"]),
  name: z.string().min(1).max(120),
  source: z.enum(["custom", "apkg", "colpkg", "txt"]),
  templates: z.array(NoteTypeTemplateSchema).min(1),
});
export type CustomNoteType = z.infer<typeof CustomNoteTypeSchema>;

export const MediaAssetSchema = z.object({
  baseName: z.string().min(1).max(80),
  createdAt: z.string().datetime(),
  ext: z.string(),
  filename: z.string().min(1),
  hash: z.string().min(6).max(16),
  id: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
});
export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const CardSchema = z.object({
  back: z.string(),
  createdAt: z.string().datetime(),
  deck: z.string().min(1).max(120),
  fieldValues: z.record(z.string(), z.string()).optional(),
  front: z.string(),
  id: z.string().min(1),
  noteType: CardNoteTypeSchema,
  tags: z.array(z.string().trim().min(1).max(40)),
  updatedAt: z.string().datetime(),
});
export type StudyCard = z.infer<typeof CardSchema>;

export const CardRevisionActionSchema = z.enum(["created", "updated", "restored", "imported"]);
export type CardRevisionAction = z.infer<typeof CardRevisionActionSchema>;

export const CardRevisionSchema = z.object({
  action: CardRevisionActionSchema,
  cardId: z.string().min(1),
  id: z.string().min(1),
  snapshot: z.object({
    deck: z.string().min(1),
    noteType: CardNoteTypeSchema,
    front: z.string(),
    back: z.string(),
    fieldValues: z.record(z.string(), z.string()).optional(),
    tags: z.array(z.string()),
  }),
  timestamp: z.string().datetime(),
});
export type CardRevision = z.infer<typeof CardRevisionSchema>;

export const DeckSettingsSchema = z.object({
  defaultDeck: z.string().min(1).max(120),
  enableTypst: z.boolean().default(false),
  lastBackupAt: z.string().datetime().nullable(),
  packageName: z.string().min(1).max(80),
  previewCss: z.string().default(""),
  typstHeader: z.string().default(DEFAULT_TYPST_HEADER),
});
export type DeckSettings = z.infer<typeof DeckSettingsSchema>;

export const WorkspaceDataSchema = z.object({
  cards: z.array(CardSchema),
  history: z.array(CardRevisionSchema),
  media: z.array(MediaAssetSchema).default([]),
  noteTypes: z.array(CustomNoteTypeSchema).default([]),
  settings: DeckSettingsSchema,
  version: z.literal(1),
});
export type WorkspaceData = z.infer<typeof WorkspaceDataSchema>;

export const BackupPayloadSchema = z.object({
  app: z.literal("anki-package-creator"),
  data: WorkspaceDataSchema,
  exportedAt: z.string().datetime(),
  version: z.literal(1),
});
export type BackupPayload = z.infer<typeof BackupPayloadSchema>;

export const NOTE_TYPE_LABELS: Record<BuiltinNoteType, string> = {
  basic: "Básico",
  basic_reversed: "Básico + Invertido",
  cloze: "Omissão (Cloze)",
};

export const REVISION_ACTION_LABELS: Record<CardRevisionAction, string> = {
  created: "Criado",
  imported: "Importado",
  restored: "Restaurado",
  updated: "Editado",
};

export function isBuiltinNoteType(id: string): id is BuiltinNoteType {
  return id === "basic" || id === "basic_reversed" || id === "cloze";
}

export function getNoteTypeLabel(id: string, customNoteTypes: CustomNoteType[]): string {
  if (isBuiltinNoteType(id)) {
    return NOTE_TYPE_LABELS[id];
  }
  return customNoteTypes.find((nt) => nt.id === id)?.name ?? id;
}

export function getCardDisplayId(card: Pick<StudyCard, "id">): string {
  const cleaned = card.id.replace(/[^a-zA-Z0-9]/g, "");
  return cleaned.slice(0, 8).toUpperCase();
}
