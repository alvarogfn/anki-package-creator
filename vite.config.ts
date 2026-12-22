import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/anki-package-creator/",
  plugins: [UnoCSS(), react()],
});
