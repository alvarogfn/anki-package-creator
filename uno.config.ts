import { defineConfig, presetWind4, transformerDirectives, transformerVariantGroup } from "unocss";

export default defineConfig({
  presets: [presetWind4()],
  transformers: [transformerDirectives(), transformerVariantGroup()],
  shortcuts: {
    "btn-primary":
      "inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-stone-50 transition-colors hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
    "btn-secondary":
      "inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
    "btn-danger":
      "inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer",
    "toolbar-chip":
      "inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-md border border-transparent px-1.5 text-xs text-stone-700 transition-colors hover:border-stone-200 hover:bg-white hover:text-stone-900",
  },
});
