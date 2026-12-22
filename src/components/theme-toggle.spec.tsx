import { beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";

import { ThemeToggle } from "components/theme-toggle";

describe("ThemeToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.removeAttribute("data-theme");
  });

  it("toggles between light and dark themes and persists the preference", async () => {
    const screen = await render(<ThemeToggle />);

    const toggle = screen.getByRole("switch", { name: "Alternar para tema escuro" });
    await expect.element(toggle).toBeVisible();
    await toggle.click();

    await expect
      .element(screen.getByRole("switch", { name: "Alternar para tema claro" }))
      .toBeVisible();
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    await screen.unmount();
    const remounted = await render(<ThemeToggle />);
    await expect
      .element(remounted.getByRole("switch", { name: "Alternar para tema claro" }))
      .toBeVisible();
  });
});
