import { definePlugin } from "@oxlint/plugins";

import { noComputedStyleRule } from "./plugins/no-computed-style.mjs";

export default definePlugin({
  meta: {
    name: "anki-package-creator",
  },
  rules: {
    "no-computed-style": noComputedStyleRule,
  },
});
