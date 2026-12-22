export function renderAnkiTemplate(
  template: string,
  fields: Record<string, string>,
  frontSide?: string,
): string {
  let output = template;

  if (frontSide !== undefined) {
    output = output.replace(/\{\{\s*FrontSide\s*\}\}/gi, frontSide);
  }

  // Handle conditional sections {{#Field}}...{{/Field}} and inverted {{^Field}}...{{/Field}}
  output = output.replace(
    /\{\{([#^])\s*([^{}]+?)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g,
    (_match, kind: string, fieldName: string, inner: string) => {
      const value = (fields[fieldName] ?? "").trim();
      const hasValue = value.length > 0;
      if (kind === "#") {
        return hasValue ? inner : "";
      }
      return hasValue ? "" : inner;
    },
  );

  // Strip modifier prefixes like cloze:, type:, text:, hint:
  output = output.replace(
    /\{\{\s*(?:(?:cloze|type|text|hint|furigana|kana|kanji):)?([^{}#/]+?)\s*\}\}/g,
    (_match, rawName: string) => {
      const key = rawName.trim();
      if (key in fields) {
        return fields[key] ?? "";
      }
      const lowerMatch = Object.keys(fields).find((k) => k.toLowerCase() === key.toLowerCase());
      if (lowerMatch) {
        return fields[lowerMatch] ?? "";
      }
      return "";
    },
  );

  return output;
}
