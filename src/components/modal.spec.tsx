import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

import { Modal } from "components/modal";

describe("Modal", () => {
  it("renders title, description, and body when open", async () => {
    const screen = await render(
      <Modal
        description="Confirme antes de continuar."
        onOpenChange={vi.fn()}
        open={true}
        title="Confirmar ação"
      >
        <p>Conteúdo do modal</p>
      </Modal>,
    );

    await expect.element(screen.getByRole("dialog")).toBeVisible();
    await expect.element(screen.getByText("Confirmar ação")).toBeVisible();
    await expect.element(screen.getByText("Confirme antes de continuar.")).toBeVisible();
    await expect.element(screen.getByText("Conteúdo do modal")).toBeVisible();
  });

  it("calls onOpenChange(false) when clicking the close button", async () => {
    const onOpenChange = vi.fn();
    const screen = await render(
      <Modal onOpenChange={onOpenChange} open={true} title="Fechar modal">
        <p>Corpo</p>
      </Modal>,
    );

    await screen.getByRole("button", { name: "Fechar modal" }).click();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not render dialog content when closed", async () => {
    const screen = await render(
      <Modal onOpenChange={vi.fn()} open={false} title="Oculto">
        <p>Invisível</p>
      </Modal>,
    );

    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
  });
});
