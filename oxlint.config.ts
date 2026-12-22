import { defineConfig } from "oxlint";

export default defineConfig({
  categories: {
    correctness: "warn",
  },
  env: {
    browser: true,
    builtin: true,
  },
  ignorePatterns: ["dist/**", "node_modules/**"],
  jsPlugins: [
    {
      name: "perfectionist",
      specifier: "eslint-plugin-perfectionist",
    },
    {
      name: "anki-package-creator",
      specifier: "./config/plugins.mjs",
    },
  ],
  overrides: [
    {
      files: ["src/**/*.tsx"],
      plugins: ["react", "react-perf"],
      rules: {
        "react/only-export-components": ["warn", { allowConstantExport: true }],
        "react/rules-of-hooks": "error",
      },
    },
    {
      files: ["**/*.test.*", "**/*.spec.*"],
      rules: {
        "anki-package-creator/no-computed-style": "error",
      },
    },
  ],
  plugins: ["typescript", "unicorn", "oxc", "import"],
  rules: {
    "import/no-cycle": "warn",
    "import/no-duplicates": "warn",
    "import/no-self-import": "warn",
    "perfectionist/sort-array-includes": "warn",
    "perfectionist/sort-classes": "warn",
    "perfectionist/sort-enums": "warn",
    "perfectionist/sort-exports": "warn",
    "perfectionist/sort-interfaces": "warn",
    "perfectionist/sort-jsx-props": "warn",
    "perfectionist/sort-maps": "warn",
    "perfectionist/sort-named-exports": "warn",
    "perfectionist/sort-object-types": "warn",
    "perfectionist/sort-objects": "warn",
    "perfectionist/sort-union-types": "warn",
    "typescript/consistent-type-imports": [
      "warn",
      { fixStyle: "separate-type-imports", prefer: "type-imports" },
    ],
    "unicorn/filename-case": ["error", { case: "kebabCase" }],
  },
});
