import { describe, expect, it } from "vitest";

import {
  CardSchema,
  CustomNoteTypeSchema,
  DEFAULT_TYPST_HEADER,
  WorkspaceDataSchema,
} from "lib/schemas";

describe("schemas", () => {
  const now = "2026-12-22T12:00:00.000Z";

  it("validates a minimal StudyCard", () => {
    const result = CardSchema.safeParse({
      back: "4",
      createdAt: now,
      deck: "Matemática",
      front: "2 + 2",
      id: "card-1",
      noteType: "nt-1",
      tags: ["álgebra"],
      updatedAt: now,
    });

    expect(result.success).toBe(true);
  });

  it("rejects a StudyCard with an empty deck name", () => {
    const result = CardSchema.safeParse({
      back: "4",
      createdAt: now,
      deck: "",
      front: "2 + 2",
      id: "card-1",
      noteType: "nt-1",
      tags: [],
      updatedAt: now,
    });

    expect(result.success).toBe(false);
  });

  it("requires at least one field and one template on CustomNoteType", () => {
    const result = CustomNoteTypeSchema.safeParse({
      createdAt: now,
      css: "",
      fields: [],
      id: "nt-empty",
      kind: "normal",
      name: "Vazio",
      source: "apkg",
      templates: [],
    });

    expect(result.success).toBe(false);
  });

  it("applies default settings for Typst and preview CSS when missing", () => {
    const result = WorkspaceDataSchema.parse({
      cards: [],
      history: [],
      settings: {
        defaultDeck: "Geral",
        lastBackupAt: null,
        packageName: "meu-baralho",
      },
      version: 1,
    });

    expect(result.noteTypes).toEqual([]);
    expect(result.media).toEqual([]);
    expect(result.settings.enableTypst).toBe(false);
    expect(result.settings.typstHeader).toBe(DEFAULT_TYPST_HEADER);
    expect(result.settings.previewCss).toBe("");
  });
});
