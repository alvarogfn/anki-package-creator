import { RouterProvider, createMemoryRouter } from "react-router";

import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { RootLayout } from "layouts/root-layout";
import {
  clearWorkspaceStorage,
  createSeedWorkspace,
  loadWorkspace,
  saveWorkspace,
} from "lib/storage";
import { AboutPage } from "pages/about-page";
import { HomePage } from "pages/home-page";
import { NotFoundPage } from "pages/not-found-page";

function renderApp(initialEntries: string[] = ["/"]) {
  const router = createMemoryRouter(
    [
      {
        Component: RootLayout,
        children: [
          { Component: HomePage, index: true },
          { Component: AboutPage, path: "sobre" },
          { Component: NotFoundPage, path: "*" },
        ],
        path: "/",
      },
    ],
    { initialEntries },
  );

  return render(<RouterProvider router={router} />);
}

describe("Anki Package Creator E2E baseline", () => {
  beforeEach(async () => {
    await clearWorkspaceStorage();
    localStorage.clear();
  });

  it("shows the mandatory .apkg/.colpkg import gate when no note types exist", async () => {
    const screen = await renderApp();

    await expect
      .element(screen.getByRole("region", { name: "Importar tipos de cards" }))
      .toBeVisible();
  });

  it("unlocks the editor when a note type exists and persists deck edits", async () => {
    const seed = createSeedWorkspace();
    const now = new Date().toISOString();
    seed.noteTypes = [
      {
        ankiId: "1700000000001",
        createdAt: now,
        css: ".card { font-family: sans-serif; }",
        fields: ["Front", "Back"],
        id: "nt-basic",
        kind: "normal",
        name: "Básico",
        source: "apkg",
        templates: [
          {
            answerFormat: "{{FrontSide}}<hr>{{Back}}",
            name: "Card 1",
            questionFormat: "{{Front}}",
          },
        ],
      },
    ];
    await saveWorkspace(seed);

    const screen = await renderApp();

    await expect
      .element(screen.getByRole("region", { name: "Barra de ferramentas do pacote" }))
      .toBeVisible();

    const newCardButton = screen.getByRole("button", { name: "+ Novo card" });
    await newCardButton.click();

    const deckInput = screen.getByPlaceholder("Ex: Matemática::Álgebra");
    await deckInput.fill("Biologia::Celular");

    const searchInput = screen.getByPlaceholder("Buscar cards…");
    await expect.element(searchInput).toBeVisible();

    await expect
      .poll(
        async () => {
          const ws = await loadWorkspace();
          return ws.cards[0]?.deck ?? ws.settings.defaultDeck;
        },
        { timeout: 5000 },
      )
      .toBe("Biologia::Celular");
  });

  it("deduplicates note types sharing the same ankiId on workspace load", async () => {
    const seed = createSeedWorkspace();
    const now = new Date().toISOString();
    const baseTemplate = [
      {
        answerFormat: "{{FrontSide}}<hr>{{Back}}",
        name: "Card 1",
        questionFormat: "{{Front}}",
      },
    ];
    seed.noteTypes = [
      {
        ankiId: "999999",
        createdAt: now,
        css: "",
        fields: ["Front", "Back"],
        id: "nt-1",
        kind: "normal",
        name: "Básico",
        source: "apkg",
        templates: baseTemplate,
      },
      {
        ankiId: "999999",
        createdAt: now,
        css: "",
        fields: ["Front", "Back"],
        id: "nt-2",
        kind: "normal",
        name: "Básico",
        source: "apkg",
        templates: baseTemplate,
      },
    ];
    seed.cards = [
      {
        back: "4",
        createdAt: now,
        deck: "Geral",
        front: "2 + 2",
        id: "card-1",
        noteType: "nt-2",
        tags: [],
        updatedAt: now,
      },
    ];
    await saveWorkspace(seed);

    const ws = await loadWorkspace();
    expect(ws.noteTypes).toHaveLength(1);
    expect(ws.noteTypes[0]?.id).toBe("nt-1");
    expect(ws.cards[0]?.noteType).toBe("nt-1");
  });

  it("toggles dark and light theme via accessible switch", async () => {
    const screen = await renderApp();

    const toDarkSwitch = screen.getByRole("switch", { name: "Alternar para tema escuro" });
    await expect.element(toDarkSwitch).toBeVisible();
    await toDarkSwitch.click();

    await expect
      .element(screen.getByRole("switch", { name: "Alternar para tema claro" }))
      .toBeVisible();
  });

  it("renders the about page", async () => {
    const screen = await renderApp(["/sobre"]);
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Arquitetura do projeto" }))
      .toBeVisible();
  });

  it("renders the not found page for unknown routes", async () => {
    const screen = await renderApp(["/rota-que-nao-existe"]);
    await expect
      .element(screen.getByRole("heading", { level: 1, name: "Página não encontrada" }))
      .toBeVisible();
  });
});
