import { openAnkiCollection } from "lib/apkg";
import { type CustomNoteType } from "lib/schemas";
import { createId } from "lib/storage";

const textDecoder = new TextDecoder("utf-8");

function readVarint(bytes: Uint8Array, offset: number): { next: number; value: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;

  while (pos < bytes.length) {
    const byte = bytes[pos] ?? 0;
    result |= (byte & 0x7f) << shift;
    pos += 1;
    if ((byte & 0x80) === 0) {
      return { next: pos, value: result >>> 0 };
    }
    shift += 7;
    if (shift >= 35) break;
  }

  return { next: pos, value: result >>> 0 };
}

function decodeProtoFields(bytes: Uint8Array): Map<number, (number | Uint8Array)[]> {
  const result = new Map<number, (number | Uint8Array)[]>();
  let pos = 0;

  while (pos < bytes.length) {
    const tag = readVarint(bytes, pos);
    pos = tag.next;
    const fieldNumber = tag.value >>> 3;
    const wireType = tag.value & 0x07;

    if (fieldNumber === 0) break;

    let entry: null | number | Uint8Array = null;

    if (wireType === 0) {
      const val = readVarint(bytes, pos);
      pos = val.next;
      entry = val.value;
    } else if (wireType === 1) {
      pos += 8;
    } else if (wireType === 2) {
      const len = readVarint(bytes, pos);
      pos = len.next;
      entry = bytes.slice(pos, pos + len.value);
      pos += len.value;
    } else if (wireType === 5) {
      pos += 4;
    } else {
      break;
    }

    if (entry !== null) {
      const list = result.get(fieldNumber) ?? [];
      list.push(entry);
      result.set(fieldNumber, list);
    }
  }

  return result;
}

function getStringField(map: Map<number, (number | Uint8Array)[]>, num: number): string {
  const val = map.get(num)?.[0];
  if (val instanceof Uint8Array) {
    return textDecoder.decode(val);
  }
  return "";
}

function getNumberField(map: Map<number, (number | Uint8Array)[]>, num: number): number {
  const val = map.get(num)?.[0];
  return typeof val === "number" ? val : 0;
}

export async function importNoteTypesFromApkg(
  file: File,
  sourceTag: "apkg" | "colpkg" = "apkg",
): Promise<CustomNoteType[]> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const collection = await openAnkiCollection(bytes);
  const now = new Date().toISOString();

  const imported: CustomNoteType[] = [];

  for (const ntRow of collection.data.notetypes) {
    const configMap = decodeProtoFields(ntRow.config);
    const kindCode = getNumberField(configMap, 1);
    const css = getStringField(configMap, 3);

    const fields = collection.data.fields
      .filter((f) => f.ntid === ntRow.id)
      .sort((a, b) => a.ord - b.ord)
      .map((f) => f.name.trim())
      .filter(Boolean);

    const templates = collection.data.templates
      .filter((t) => t.ntid === ntRow.id)
      .sort((a, b) => a.ord - b.ord)
      .map((t) => {
        const tplMap = decodeProtoFields(t.config);
        return {
          answerFormat: getStringField(tplMap, 2),
          name: t.name.trim() || `Card ${t.ord + 1}`,
          questionFormat: getStringField(tplMap, 1),
        };
      });

    if (fields.length === 0) continue;

    const kind: "cloze" | "normal" = kindCode === 1 ? "cloze" : "normal";
    const safeTemplates =
      templates.length > 0
        ? templates
        : [
            {
              answerFormat:
                kind === "cloze"
                  ? `{{cloze:${fields[0]}}}`
                  : `{{FrontSide}}<hr id="answer">${fields[1] ? `{{${fields[1]}}}` : ""}`,
              name: "Card 1",
              questionFormat: kind === "cloze" ? `{{cloze:${fields[0]}}}` : `{{${fields[0]}}}`,
            },
          ];

    imported.push({
      ankiId: String(ntRow.id),
      createdAt: now,
      css,
      fields,
      id: createId(),
      kind,
      name: ntRow.name.trim() || `Tipo importado (.${sourceTag})`,
      source: sourceTag,
      templates: safeTemplates,
    });
  }

  if (imported.length === 0) {
    throw new Error(`Nenhum tipo de nota válido foi encontrado neste arquivo .${sourceTag}.`);
  }

  return imported;
}

export async function importNoteTypesFromFile(file: File): Promise<CustomNoteType[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".colpkg")) {
    return importNoteTypesFromApkg(file, "colpkg");
  }
  if (lower.endsWith(".apkg")) {
    return importNoteTypesFromApkg(file, "apkg");
  }
  throw new Error("Formato não suportado. Envie um arquivo .colpkg ou .apkg.");
}
