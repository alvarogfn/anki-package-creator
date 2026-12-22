import { type SqlJsStatic } from "sql.js";
import initSqlJs from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import { Deck, DeckConfig, Note, Notetype, Package } from "ankipack";
import { type StudyCard } from "./schemas";

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
  }
  return sqlPromise;
}

const DEFAULT_CARD_CSS = `
.card {
  font-family: "Plus Jakarta Sans", Arial, sans-serif;
  font-size: 18px;
  line-height: 1.55;
  text-align: left;
  color: #1c1917;
  background-color: #fafaf9;
  padding: 20px;
}
code {
  font-family: "JetBrains Mono", monospace;
  font-size: 0.9em;
  background: #f5f5f4;
  padding: 2px 5px;
  border-radius: 4px;
}
`.trim();

function slugifyFilename(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "anki-package";
}

function normalizeForAnki(content: string): string {
  if (content.includes("<p") || content.includes("<div") || content.includes("<br")) {
    return content;
  }
  return content.replace(/\n/g, "<br>");
}

export async function exportCardsToApkg(cards: StudyCard[], packageName: string): Promise<void> {
  if (cards.length === 0) {
    throw new Error("Adicione ao menos um card antes de exportar o pacote .apkg.");
  }

  const SQL = await getSql();
  const pkg = new Package();

  const basicType = Notetype.basic({ name: "APC Básico", css: DEFAULT_CARD_CSS });
  const reversedType = Notetype.basicAndReversed({
    name: "APC Básico + Invertido",
    css: DEFAULT_CARD_CSS,
  });
  const clozeType = Notetype.cloze({ name: "APC Cloze", css: DEFAULT_CARD_CSS });

  const decksMap = new Map<string, Deck>();

  for (const card of cards) {
    const deckName = card.deck.trim() || "Geral";
    let deck = decksMap.get(deckName);

    if (!deck) {
      deck = new Deck({
        name: deckName,
        description: `Gerado por Anki Package Creator (${packageName})`,
        config: new DeckConfig({
          name: `${deckName} Config`,
          desiredRetention: 0.9,
        }),
      });
      decksMap.set(deckName, deck);
      pkg.addDeck(deck);
    }

    const notetype =
      card.noteType === "cloze"
        ? clozeType
        : card.noteType === "basic_reversed"
          ? reversedType
          : basicType;

    const note = new Note({
      notetype,
      fields: [normalizeForAnki(card.front), normalizeForAnki(card.back)],
      tags: card.tags,
      guid: card.id,
    });

    deck.addNote(note);
  }

  const bytes = await pkg.toUint8Array(SQL);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/octet-stream",
  });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${slugifyFilename(packageName)}.apkg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
