import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import path from "node:path";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/anki-package-creator/",
  define: {
    PACKAGE_VERSION: JSON.stringify("3.2.2"),
  },
  plugins: [UnoCSS(), react()],
  resolve: {
    alias: {
      components: path.resolve(__dirname, "./src/components"),
      layouts: path.resolve(__dirname, "./src/layouts"),
      lib: path.resolve(__dirname, "./src/lib"),
      pages: path.resolve(__dirname, "./src/pages"),
    },
  },
  test: {
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(),
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
    },
  },
});
