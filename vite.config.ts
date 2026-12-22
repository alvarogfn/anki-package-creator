import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/anki-package-creator/",
  define: {
    PACKAGE_VERSION: JSON.stringify("3.2.2"),
  },
  plugins: [UnoCSS(), react()],
});
