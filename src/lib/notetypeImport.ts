import { openAnkiCollection } from "./apkg";
import { type CustomNoteType } from "./schemas";
import { createId } from "./storage";

const textDecoder = new TextDecoder("utf-8");

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } {
  let result = 0;
  let shift = 0;
  let pos = offset;

  while (pos < bytes.length) {
    const byte = bytes[pos] ?? 0;
    result |= (byte & 0x7f) << shift;
    pos += 1;
    if ((byte & 0x80) === 0) {
      return { value: result >>> 0, next: pos };
    }
    shift += 7;
    if (shift >= 35) break;
  }

  return { value: result >>> 0, next: pos };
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

    let entry: number | Uint8Array | null = null;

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
          name: t.name.trim() || `Card ${t.ord + 1}`,
          questionFormat: getStringField(tplMap, 1),
          answerFormat: getStringField(tplMap, 2),
        };
      });

    if (fields.length === 0) continue;

    const kind: "normal" | "cloze" = kindCode === 1 ? "cloze" : "normal";
    const safeTemplates =
      templates.length > 0
        ? templates
        : [
            {
              name: "Card 1",
              questionFormat: kind === "cloze" ? `{{cloze:${fields[0]}}}` : `{{${fields[0]}}}`,
              answerFormat:
                kind === "cloze"
                  ? `{{cloze:${fields[0]}}}`
                  : `{{FrontSide}}<hr id="answer">${fields[1] ? `{{${fields[1]}}}` : ""}`,
            },
          ];

    imported.push({
      id: createId(),
      ankiId: String(ntRow.id),
      name: ntRow.name.trim() || `Tipo importado (.${sourceTag})`,
      kind,
      fields,
      templates: safeTemplates,
      css,
      source: sourceTag,
      createdAt: now,
    });
  }

  if (imported.length === 0) {
    throw new Error(`Nenhum tipo de nota válido foi encontrado neste arquivo .${sourceTag}.`);
  }

  return imported;
}

function resolveTxtSeparator(headerValue: string): string {
  const normalized = headerValue.trim().toLowerCase();
  if (normalized === "tab") return "\t";
  if (normalized === "semicolon") return ";";
  if (normalized === "comma") return ",";
  if (normalized === "pipe") return "|";
  if (normalized === "space") return " ";
  return headerValue || "\t";
}

export async function importNoteTypesFromTxt(file: File): Promise<CustomNoteType[]> {
  const rawText = await file.text();
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    throw new Error("O arquivo .txt está vazio.");
  }

  let separator = "\t";
  let declaredName = file.name.replace(/\.txt$/i, "").trim() || "Tipo importado (.txt)";
  let declaredFields: string[] = [];
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("#")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const key = line.slice(1, colonIdx).trim().toLowerCase();
        const value = line.slice(colonIdx + 1).trim();
        if (key === "separator") {
          separator = resolveTxtSeparator(value);
        } else if (key === "notetype" || key === "deck") {
          if (key === "notetype" && value) declaredName = value;
        } else if (key === "columns" && value) {
          declaredFields = value
            .split(separator)
            .map((col) => col.trim())
            .filter(Boolean);
        }
      }
      continue;
    }
    dataLines.push(line);
  }

  if (declaredFields.length === 0) {
    const firstDataLine = dataLines[0];
    if (!firstDataLine) {
      throw new Error("Não foi possível identificar campos no arquivo .txt.");
    }

    if (separator === "\t" && !firstDataLine.includes("\t")) {
      if (firstDataLine.includes(";")) separator = ";";
      else if (firstDataLine.includes("|")) separator = "|";
      else if (firstDataLine.includes(",")) separator = ",";
    }

    const parts = firstDataLine.split(separator).map((p) => p.trim());
    const looksLikeHeader =
      parts.length >= 2 &&
      parts.every((p) => p.length > 0 && p.length <= 32 && !p.includes("\\(") && !p.includes("{{"));

    if (looksLikeHeader && dataLines.length > 1) {
      declaredFields = parts;
    } else {
      const defaults = ["Frente", "Verso", "Extra", "Notas", "Contexto"];
      declaredFields = parts.map((_, idx) => defaults[idx] ?? `Campo ${idx + 1}`);
    }
  }

  const uniqueFields = Array.from(new Set(declaredFields.filter(Boolean)));
  if (uniqueFields.length === 0) {
    throw new Error("O arquivo .txt não contém colunas válidas para criar um tipo de nota.");
  }

  const isCloze = dataLines.some((line) => /\{\{c\d+::/.test(line));
  const firstField = uniqueFields[0] ?? "Frente";
  const restFields = uniqueFields.slice(1);

  const questionFormat = isCloze ? `{{cloze:${firstField}}}` : `{{${firstField}}}`;
  const answerBody = restFields
    .map(
      (field) =>
        `{{#${field}}}<div class="field-${field.toLowerCase().replace(/[^a-z0-9]+/g, "-")}">{{${field}}}</div>{{/${field}}}`,
    )
    .join("\n");

  const answerFormat = isCloze
    ? `${questionFormat}${answerBody ? `\n<hr id="answer">\n${answerBody}` : ""}`
    : `{{FrontSide}}\n<hr id="answer">\n${answerBody}`;

  return [
    {
      id: createId(),
      name: declaredName,
      kind: isCloze ? "cloze" : "normal",
      fields: uniqueFields,
      templates: [
        {
          name: "Card 1",
          questionFormat,
          answerFormat,
        },
      ],
      css: "",
      source: "txt",
      createdAt: new Date().toISOString(),
    },
  ];
}

export async function importNoteTypesFromFile(file: File): Promise<CustomNoteType[]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".colpkg")) {
    return importNoteTypesFromApkg(file, "colpkg");
  }
  if (lower.endsWith(".apkg")) {
    return importNoteTypesFromApkg(file, "apkg");
  }
  if (lower.endsWith(".txt")) {
    return importNoteTypesFromTxt(file);
  }
  throw new Error("Formato não suportado. Envie um arquivo .apkg, .colpkg ou .txt.");
}
