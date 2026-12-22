import { defineConfig } from "oxfmt";

export default defineConfig({
  endOfLine: "lf",
  ignorePatterns: ["dist/**", "node_modules/**"],
  printWidth: 100,
  semi: true,
  singleQuote: false,
  sortImports: {
    customGroups: [
      {
        elementNamePattern: ["react", "react-*", "react-*/**", "react/**"],
        groupName: "react",
      },
    ],
    groups: [
      "react",
      ["type-builtin", "value-builtin", "type-external", "value-external"],
      ["type-internal", "value-internal"],
      ["type-parent", "value-parent", "type-sibling", "value-sibling", "type-index", "value-index"],
    ],
    internalPattern: ["components/", "layouts/", "lib/", "pages/"],
    newlinesBetween: true,
  },
  tabWidth: 2,
  trailingComma: "all",
  useTabs: false,
});
