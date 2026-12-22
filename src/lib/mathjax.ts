import { liteAdaptor } from "mathjax-full/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { AllPackages } from "mathjax-full/js/input/tex/AllPackages.js";
import { mathjax } from "mathjax-full/js/mathjax.js";
import { SVG } from "mathjax-full/js/output/svg.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const tex = new TeX({
  packages: AllPackages,
});

const svg = new SVG({
  fontCache: "none",
});

const mathDocument = mathjax.document("", {
  InputJax: tex,
  OutputJax: svg,
});

const MATH_TOKEN_REGEX_ALL =
  /(\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;

const MATH_TOKEN_REGEX_LATEX_ONLY = /(\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;

const CLOZE_REGEX = /\{\{c(\d+)::([\s\S]+?)(?:::([\s\S]*?))?\}\}/g;

const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "code",
  "pre",
  "br",
  "p",
  "div",
  "span",
  "ul",
  "ol",
  "li",
  "hr",
  "sub",
  "sup",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
]);

export function hasMathJax(content: string, options?: { disableDollarMath?: boolean }): boolean {
  const regex = options?.disableDollarMath ? MATH_TOKEN_REGEX_LATEX_ONLY : MATH_TOKEN_REGEX_ALL;
  regex.lastIndex = 0;
  return regex.test(content);
}

export function renderTexToSvg(expression: string, display: boolean): string {
  try {
    const node = mathDocument.convert(expression.trim(), { display });
    return adaptor.outerHTML(node);
  } catch {
    const escaped = expression.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return `<span class="mjx-error" title="Erro de sintaxe LaTeX">${escaped}</span>`;
  }
}

function sanitizeHtmlFragment(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const walk = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const tag = el.tagName.toLowerCase();

        if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object") {
          el.remove();
          continue;
        }

        if (!ALLOWED_TAGS.has(tag)) {
          const fragment = doc.createDocumentFragment();
          while (el.firstChild) {
            fragment.appendChild(el.firstChild);
          }
          el.replaceWith(fragment);
          walk(node);
          continue;
        }

        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith("on")) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === "style") {
            const safeDecls = attr.value
              .split(";")
              .map((part) => part.trim())
              .filter((part) => {
                const lower = part.toLowerCase();
                return (
                  lower.startsWith("color:") ||
                  lower.startsWith("background-color:") ||
                  lower.startsWith("font-weight:") ||
                  lower.startsWith("font-style:") ||
                  lower.startsWith("text-decoration:")
                );
              })
              .join("; ");
            if (safeDecls) {
              el.setAttribute("style", safeDecls);
            } else {
              el.removeAttribute("style");
            }
            continue;
          }
          if (name !== "class" && name !== "title") {
            el.removeAttribute(attr.name);
          }
        }

        walk(el);
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}

function processCloze(input: string, mode: "answer" | "plain" | "question"): string {
  if (mode === "plain") {
    return input;
  }

  return input.replace(CLOZE_REGEX, (_match, index: string, content: string, hint?: string) => {
    if (mode === "question") {
      const label = hint?.trim() ? hint.trim() : `[...]`;
      return `<span class="cloze-blank" title="Omissão c${index}">${label}</span>`;
    }
    return `<span class="cloze-answer" title="Omissão c${index}">${content}</span>`;
  });
}

function escapeTexText(text: string): string {
  return text.replace(/([\\{}$%#&_])/g, "\\$1");
}

function processClozeInTex(expression: string, mode: "answer" | "plain" | "question"): string {
  if (mode === "plain") {
    return expression;
  }

  return expression.replace(
    CLOZE_REGEX,
    (_match, _index: string, content: string, hint?: string) => {
      if (mode === "question") {
        const label = hint?.trim() ? hint.trim() : "...";
        return `{\\color{#d97706}{\\text{[${escapeTexText(label)}]}}}`;
      }
      return `{\\color{#059669}{${content}}}`;
    },
  );
}

export function renderCardHtml(
  rawContent: string,
  options?: { clozeMode?: "answer" | "plain" | "question"; disableDollarMath?: boolean },
): string {
  const clozeMode = options?.clozeMode ?? "plain";
  const regex = options?.disableDollarMath ? MATH_TOKEN_REGEX_LATEX_ONLY : MATH_TOKEN_REGEX_ALL;
  const placeholders = new Map<string, string>();
  let counter = 0;

  const withPlaceholders = rawContent.replace(regex, (match) => {
    let expression = match;
    let display = false;

    if (match.startsWith("\\[") && match.endsWith("\\]")) {
      expression = match.slice(2, -2);
      display = true;
    } else if (match.startsWith("$$") && match.endsWith("$$")) {
      expression = match.slice(2, -2);
      display = true;
    } else if (match.startsWith("\\(") && match.endsWith("\\)")) {
      expression = match.slice(2, -2);
      display = false;
    } else if (match.startsWith("$") && match.endsWith("$")) {
      expression = match.slice(1, -1);
      display = false;
    }

    const token = `__MATHJAX_TOKEN_${counter++}__`;
    const processedExpression = processClozeInTex(expression, clozeMode);
    const rendered = renderTexToSvg(processedExpression, display);
    placeholders.set(
      token,
      display
        ? `<div class="mjx-block">${rendered}</div>`
        : `<span class="mjx-inline">${rendered}</span>`,
    );
    return token;
  });

  const hasHtmlTags = /<\/?(p|div|br|b|strong|i|em|u|s|code|pre|ul|ol|li|span|sub|sup|hr)\b/i.test(
    withPlaceholders,
  );
  const withCloze = processCloze(
    hasHtmlTags ? withPlaceholders : withPlaceholders.replace(/\n/g, "<br>"),
    clozeMode,
  );

  let sanitized = sanitizeHtmlFragment(withCloze);

  for (const [token, svgHtml] of placeholders) {
    sanitized = sanitized.replaceAll(token, svgHtml);
  }

  return sanitized;
}
