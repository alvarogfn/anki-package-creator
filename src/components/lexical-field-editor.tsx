import { useEffect, useMemo, useRef, useState } from "react";

import { $generateHtmlFromNodes, $generateNodesFromDOM } from "@lexical/html";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { $patchStyleText } from "@lexical/selection";
import {
  $createParagraphNode,
  $createRangeSelection,
  $createTextNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_LOW,
  FOCUS_COMMAND,
  FORMAT_TEXT_COMMAND,
  TextNode,
  type EditorState,
  type TextFormatType,
} from "lexical";

import {
  $createFormulaBlockNode,
  $createFormulaInlineNode,
  FormulaBlockNode,
  FormulaInlineNode,
  type FormulaBlockKind,
  type FormulaInlineKind,
} from "components/formula-editor-nodes";
import { isVideoAsset } from "lib/media-storage";
import { type MediaAsset } from "lib/schemas";
import {
  clearEditorCssHighlights,
  observeThemeChange,
  onShikiReady,
  updateEditorCssHighlights,
} from "lib/syntax-highlight";

interface LexicalFieldEditorProps {
  id: string;
  label: string;
  media?: MediaAsset[];
  onChange: (html: string) => void;
  onEditorFocus?: (insertAtCursor: (text: string) => void) => void;
  placeholder: string;
  typstEnabled?: boolean;
  value: string;
}

const COLOR_SWATCHES = [
  "#1c1917", // stone-900
  "#dc2626", // red-600
  "#d97706", // amber-600
  "#059669", // emerald-600
  "#2563eb", // blue-600
  "#7c3aed", // violet-600
] as const;

const HIGHLIGHT_SWATCHES = [
  "#fef08a", // yellow-200
  "#bbf7d0", // green-200
  "#bae6fd", // sky-200
  "#fbcfe8", // pink-200
  "#fed7aa", // orange-200
] as const;

const HYDRATE_FORMULA_REGEX =
  /(?:<p\b[^>]*>\s*\$\$\s*<\/p>([\s\S]+?)<p\b[^>]*>\s*\$\$\s*<\/p>|\$\$([\s\S]+?)\$\$|<p\b[^>]*>\s*\$\s*<\/p>([\s\S]+?)<p\b[^>]*>\s*\$\s*<\/p>|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\$)([^$]+?)(?<!\$)\$)/gi;

function htmlFragmentToCode(raw: string): string {
  const withNewlines = raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p\b[^>]*>/gi, "\n")
    .replace(/<\/div>\s*<div\b[^>]*>/gi, "\n")
    .replace(/<\/?(?:p|div|span|b|strong|i|em|u|s|code|pre)\b[^>]*>/gi, "");
  const doc = new DOMParser().parseFromString(`<pre>${withNewlines}</pre>`, "text/html");
  return (doc.body.textContent ?? withNewlines).replace(/\u00a0/g, " ").trim();
}

function appendHtmlChunk(
  editor: Parameters<typeof $generateNodesFromDOM>[0],
  chunk: string,
  targetParagraph: { current: null | ReturnType<typeof $createParagraphNode> },
) {
  if (!chunk.trim()) return;
  const htmlInput =
    chunk.includes("<p") || chunk.includes("<div")
      ? chunk
      : `<p>${chunk.replace(/\n/g, "<br>")}</p>`;
  const dom = new DOMParser().parseFromString(htmlInput, "text/html");
  const nodes = $generateNodesFromDOM(editor, dom);
  const root = $getRoot();

  for (const node of nodes) {
    if (node.getType() === "paragraph" || node instanceof FormulaBlockNode) {
      root.append(node);
      targetParagraph.current = null;
    } else {
      if (!targetParagraph.current) {
        targetParagraph.current = $createParagraphNode();
        root.append(targetParagraph.current);
      }
      targetParagraph.current.append(node);
    }
  }
}

function SyncExternalValuePlugin({
  lastEmittedRef,
  value,
}: {
  lastEmittedRef: React.MutableRefObject<string>;
  value: string;
}) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (value === lastEmittedRef.current) {
      return;
    }

    lastEmittedRef.current = value;
    editor.update(
      () => {
        const root = $getRoot();
        root.clear();

        if (!value.trim()) {
          return;
        }

        const htmlInput =
          value.includes("<p") || value.includes("<div")
            ? value
            : `<p>${value.replace(/\n/g, "<br>")}</p>`;

        HYDRATE_FORMULA_REGEX.lastIndex = 0;
        let cursor = 0;
        let match: null | RegExpExecArray;
        const targetParagraph: { current: null | ReturnType<typeof $createParagraphNode> } = {
          current: null,
        };

        while ((match = HYDRATE_FORMULA_REGEX.exec(htmlInput)) !== null) {
          const before = htmlInput.slice(cursor, match.index);
          appendHtmlChunk(editor, before, targetParagraph);

          const htmlTypstDoc = match[1];
          const inlineTypstDoc = match[2];
          const htmlTypstMath = match[3];
          const mjxBlock = match[4];
          const mjxInline = match[5];
          const singleDollar = match[6];

          if (htmlTypstDoc !== undefined || inlineTypstDoc !== undefined) {
            const code = htmlFragmentToCode(htmlTypstDoc ?? inlineTypstDoc ?? "");
            root.append($createFormulaBlockNode("typst-doc", code, false));
            targetParagraph.current = null;
          } else if (htmlTypstMath !== undefined) {
            root.append(
              $createFormulaBlockNode("typst-math-block", htmlFragmentToCode(htmlTypstMath), false),
            );
            targetParagraph.current = null;
          } else if (mjxBlock !== undefined) {
            root.append($createFormulaBlockNode("mjx-block", htmlFragmentToCode(mjxBlock), false));
            targetParagraph.current = null;
          } else if (mjxInline !== undefined) {
            if (!targetParagraph.current) {
              targetParagraph.current = $createParagraphNode();
              root.append(targetParagraph.current);
            }
            targetParagraph.current.append(
              $createFormulaInlineNode("mjx-inline", htmlFragmentToCode(mjxInline), false),
            );
          } else if (singleDollar !== undefined) {
            const isBlock =
              /<(?:br|\/p|p\b|\/div|div\b)/i.test(singleDollar) ||
              singleDollar.includes("\n") ||
              (/^\s/.test(singleDollar) && /\s$/.test(singleDollar));
            if (isBlock) {
              root.append(
                $createFormulaBlockNode(
                  "typst-math-block",
                  htmlFragmentToCode(singleDollar),
                  false,
                ),
              );
              targetParagraph.current = null;
            } else {
              if (!targetParagraph.current) {
                targetParagraph.current = $createParagraphNode();
                root.append(targetParagraph.current);
              }
              targetParagraph.current.append(
                $createFormulaInlineNode("typst-inline", htmlFragmentToCode(singleDollar), false),
              );
            }
          }

          cursor = match.index + match[0].length;
        }

        if (cursor < htmlInput.length) {
          appendHtmlChunk(editor, htmlInput.slice(cursor), targetParagraph);
        }
      },
      { tag: "external-sync" },
    );
  }, [editor, lastEmittedRef, value]);

  return null;
}

const INLINE_TRIGGER_PATTERNS: Array<{
  create: (code: string) => FormulaBlockNode | FormulaInlineNode;
  regex: RegExp;
}> = [
  {
    create: (code) => $createFormulaBlockNode("typst-doc", code.trim(), true),
    regex: /\$\$([^$]+)\$\$$/,
  },
  {
    create: (code) => $createFormulaBlockNode("mjx-block", code.trim(), true),
    regex: /\\\[([^\]]*)\\\]$/,
  },
  {
    create: (code) => $createFormulaInlineNode("mjx-inline", code, true),
    regex: /\\\(([^)]*)\\\)$/,
  },
  {
    create: (code) =>
      /^\s/.test(code) && /\s$/.test(code)
        ? $createFormulaBlockNode("typst-math-block", code.trim(), true)
        : $createFormulaInlineNode("typst-inline", code, true),
    regex: /\$(?!\$)([^$]+)\$$/,
  },
];

function AutoConvertFormulaPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerNodeTransform(TextNode, (textNode) => {
      if (!textNode.isSimpleText() || !textNode.isAttached()) return;
      const text = textNode.getTextContent();

      for (const pattern of INLINE_TRIGGER_PATTERNS) {
        const match = pattern.regex.exec(text);
        if (!match || match.index === undefined) continue;

        const inner = match[1] ?? "";
        const start = match.index;
        const end = start + match[0].length;
        const before = text.slice(0, start);
        const after = text.slice(end);
        const formulaNode = pattern.create(inner);

        if (formulaNode instanceof FormulaBlockNode) {
          const parent = textNode.getParent();
          if (!parent || !parent.isAttached()) return;

          if (before) {
            textNode.setTextContent(before);
            parent.insertAfter(formulaNode);
          } else if (parent.getChildrenSize() === 1) {
            parent.replace(formulaNode);
          } else {
            textNode.remove();
            parent.insertAfter(formulaNode);
          }

          // Always ensure an editable paragraph exists below the block node
          if (after) {
            const afterPara = $createParagraphNode();
            afterPara.append($createTextNode(after));
            formulaNode.insertAfter(afterPara);
          } else if (!formulaNode.getNextSibling()) {
            formulaNode.insertAfter($createParagraphNode());
          }
          // Clear stale selection inside Lexical so autoFocus in the mini-editor works cleanly
          $setSelection(null);
        } else {
          if (before) {
            textNode.setTextContent(before);
            textNode.insertAfter(formulaNode);
          } else {
            textNode.replace(formulaNode);
          }
          if (after) {
            formulaNode.insertAfter($createTextNode(after));
          } else if (!formulaNode.getNextSibling()) {
            formulaNode.insertAfter($createTextNode(" "));
          }
          $setSelection(null);
        }
        return;
      }
    });
  }, [editor]);

  return null;
}

interface SavedRange {
  anchorKey: string;
  anchorOffset: number;
  anchorType: "element" | "text";
  focusKey: string;
  focusOffset: number;
  focusType: "element" | "text";
}

function ActiveEditorPlugin({
  onEditorFocus,
}: {
  onEditorFocus?: (insertAtCursor: (text: string) => void) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const savedRangeRef = useRef<null | SavedRange>(null);
  const onEditorFocusRef = useRef(onEditorFocus);

  useEffect(() => {
    onEditorFocusRef.current = onEditorFocus;
  }, [onEditorFocus]);

  useEffect(() => {
    const insertAtCursor = (text: string) => {
      editor.update(() => {
        let selection = $getSelection();
        if (!$isRangeSelection(selection) && savedRangeRef.current) {
          const s = savedRangeRef.current;
          try {
            const range = $createRangeSelection();
            range.anchor.set(s.anchorKey, s.anchorOffset, s.anchorType);
            range.focus.set(s.focusKey, s.focusOffset, s.focusType);
            $setSelection(range);
            selection = range;
          } catch {
            selection = null;
          }
        }
        if ($isRangeSelection(selection)) {
          selection.insertText(text);
        } else {
          $getRoot().append($createTextNode(text));
        }
      });
      editor.focus();
    };

    const unregisterUpdate = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          savedRangeRef.current = {
            anchorKey: selection.anchor.key,
            anchorOffset: selection.anchor.offset,
            anchorType: selection.anchor.type,
            focusKey: selection.focus.key,
            focusOffset: selection.focus.offset,
            focusType: selection.focus.type,
          };
        }
      });
    });

    const unregisterFocus = editor.registerCommand(
      FOCUS_COMMAND,
      () => {
        onEditorFocusRef.current?.(insertAtCursor);
        return false;
      },
      COMMAND_PRIORITY_LOW,
    );

    return () => {
      unregisterUpdate();
      unregisterFocus();
    };
  }, [editor]);

  return null;
}

function SyntaxHighlightPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    let activeRoot: HTMLElement | null = editor.getRootElement();
    const refresh = () => {
      if (activeRoot) {
        updateEditorCssHighlights(activeRoot);
      }
    };

    const unregisterRoot = editor.registerRootListener((nextRoot, prevRoot) => {
      if (prevRoot) {
        clearEditorCssHighlights(prevRoot);
      }
      activeRoot = nextRoot;
      if (nextRoot) {
        requestAnimationFrame(() => updateEditorCssHighlights(nextRoot));
      }
    });

    const unregisterUpdate = editor.registerUpdateListener(() => {
      requestAnimationFrame(refresh);
    });

    const offShiki = onShikiReady(() => {
      requestAnimationFrame(refresh);
    });

    const offTheme = observeThemeChange(() => {
      requestAnimationFrame(refresh);
    });

    if (activeRoot) {
      requestAnimationFrame(refresh);
    }

    return () => {
      unregisterRoot();
      unregisterUpdate();
      offShiki();
      offTheme();
      if (activeRoot) {
        clearEditorCssHighlights(activeRoot);
      }
    };
  }, [editor]);

  return null;
}

function MediaAutocompletePlugin({ media }: { media: MediaAsset[] }) {
  const [editor] = useLexicalComposerContext();
  const [query, setQuery] = useState<null | string>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const matches = useMemo(() => {
    if (query === null) return [];
    const q = query.trim().toLowerCase();
    return media.filter((item) => item.filename.toLowerCase().includes(q)).slice(0, 6);
  }, [media, query]);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
          setQuery(null);
          return;
        }
        const anchorNode = selection.anchor.getNode();
        const text = anchorNode.getTextContent().slice(0, selection.anchor.offset);
        const match = /(?:^|\s)@([^\s]*)$/.exec(text);
        if (match) {
          setQuery(match[1] ?? "");
          setActiveIndex(0);
        } else {
          setQuery(null);
        }
      });
    });
  }, [editor]);

  function selectMedia(asset: MediaAsset) {
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;

      const anchor = selection.anchor;
      const node = anchor.getNode();
      const text = node.getTextContent();
      const before = text.slice(0, anchor.offset);
      const match = /@([^\s]*)$/.exec(before);
      const token = `[[media:${asset.filename}]]`;

      if (match && match.index !== undefined) {
        const startOffset = match.index;
        const endOffset = anchor.offset;
        selection.anchor.set(anchor.key, startOffset, anchor.type);
        selection.focus.set(anchor.key, endOffset, anchor.type);
        selection.insertText(token);
      } else {
        selection.insertText(token);
      }
    });
    setQuery(null);
    editor.focus();
  }

  if (query === null || media.length === 0 || matches.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Autocomplete de mídia"
      className="absolute right-3 bottom-2 left-3 z-20 max-h-48 overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 shadow-lg"
      role="listbox"
    >
      {matches.map((asset, idx) => (
        <button
          aria-selected={idx === activeIndex}
          className={[
            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
            idx === activeIndex
              ? "bg-stone-900 text-stone-50"
              : "text-stone-700 hover:bg-stone-100",
          ].join(" ")}
          key={asset.id}
          onMouseDown={(e) => {
            e.preventDefault();
            selectMedia(asset);
          }}
          role="option"
          type="button"
        >
          <span className="truncate font-mono">{asset.filename}</span>
          <span className="shrink-0 text-[10px] opacity-75">
            {isVideoAsset(asset) ? "Vídeo" : asset.ext === ".gif" ? "GIF" : "Imagem"}
          </span>
        </button>
      ))}
    </div>
  );
}

function LexicalToolbar({ media, typstEnabled }: { media: MediaAsset[]; typstEnabled: boolean }) {
  const [editor] = useLexicalComposerContext();
  const [activeColor, setActiveColor] = useState("#dc2626");
  const [activeHighlight, setActiveHighlight] = useState("#fef08a");
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);

  function format(type: TextFormatType) {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, type);
    editor.focus();
  }

  function applyColor(color: null | string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $patchStyleText(selection, { color });
      }
    });
    if (color) setActiveColor(color);
    editor.focus();
  }

  function applyHighlight(bgColor: null | string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $patchStyleText(selection, { "background-color": bgColor });
      }
    });
    if (bgColor) setActiveHighlight(bgColor);
    editor.focus();
  }

  function wrapWithDelimiters(prefix: string, suffix: string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        const selectedText = selection.getTextContent();
        const textToInsert = `${prefix}${selectedText}${suffix}`;
        selection.insertText(textToInsert);

        if (!selectedText) {
          const updatedSelection = $getSelection();
          if ($isRangeSelection(updatedSelection) && updatedSelection.isCollapsed()) {
            const point = updatedSelection.anchor;
            const nextOffset = Math.max(0, point.offset - suffix.length);
            updatedSelection.anchor.set(point.key, nextOffset, point.type);
            updatedSelection.focus.set(point.key, nextOffset, point.type);
          }
        }
      } else {
        const node = $createTextNode(`${prefix}${suffix}`);
        $getRoot().append(node);
        node.select(prefix.length, prefix.length);
      }
    });
    editor.focus();
  }

  function insertFormulaInline(kind: FormulaInlineKind) {
    editor.update(() => {
      const selection = $getSelection();
      const selectedText = $isRangeSelection(selection) ? selection.getTextContent() : "";
      const node = $createFormulaInlineNode(kind, selectedText, true);
      if ($isRangeSelection(selection)) {
        selection.insertNodes([node]);
      } else {
        const para = $createParagraphNode();
        para.append(node);
        $getRoot().append(para);
      }
      if (!node.getNextSibling()) {
        node.insertAfter($createTextNode(" "));
      }
      $setSelection(null);
    });
  }

  function insertFormulaBlock(kind: FormulaBlockKind) {
    editor.update(() => {
      const selection = $getSelection();
      const selectedText = $isRangeSelection(selection) ? selection.getTextContent() : "";
      const node = $createFormulaBlockNode(kind, selectedText, true);
      $insertNodes([node]);
      if (!node.getNextSibling()) {
        node.insertAfter($createParagraphNode());
      }
      $setSelection(null);
    });
  }

  function insertMediaToken(filename: string) {
    const token = `[[media:${filename}]]`;
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        selection.insertText(token);
      } else {
        $getRoot().append($createTextNode(token));
      }
    });
    setMediaMenuOpen(false);
    editor.focus();
  }

  return (
    <div className="relative flex flex-wrap items-center gap-1 border-b border-stone-200 bg-stone-50 px-2.5 py-1.5">
      <button
        className="toolbar-chip font-bold"
        onClick={() => format("bold")}
        title="Negrito"
        type="button"
      >
        B
      </button>
      <button
        className="toolbar-chip italic"
        onClick={() => format("italic")}
        title="Itálico"
        type="button"
      >
        I
      </button>
      <button
        className="toolbar-chip underline"
        onClick={() => format("underline")}
        title="Sublinhado"
        type="button"
      >
        U
      </button>
      <button
        className="toolbar-chip font-mono"
        onClick={() => format("code")}
        title="Código inline"
        type="button"
      >
        {"</>"}
      </button>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-stone-300" />

      {/* Seletor de cor */}
      <div aria-label="Cor do texto" className="flex items-center gap-1" role="group">
        <label
          className="toolbar-chip relative flex items-center gap-1 overflow-hidden px-1.5"
          title="Escolher cor personalizada"
        >
          <span className="text-[11px] font-semibold">A</span>
          <span
            className="h-2.5 w-2.5 rounded-sm border border-stone-300"
            style={{ backgroundColor: activeColor }}
          />
          <input
            aria-label="Seletor de cor do texto"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => applyColor(e.target.value)}
            type="color"
            value={activeColor}
          />
        </label>

        {COLOR_SWATCHES.map((swatch) => (
          <button
            aria-label={`Aplicar cor ${swatch}`}
            className="h-4 w-4 cursor-pointer rounded-full border border-stone-300 transition-transform hover:scale-110"
            key={swatch}
            onClick={() => applyColor(swatch)}
            style={{ backgroundColor: swatch }}
            title={`Cor ${swatch}`}
            type="button"
          />
        ))}

        <button
          aria-label="Remover cor do texto"
          className="toolbar-chip min-w-5 px-1 text-[11px] text-stone-500"
          onClick={() => applyColor(null)}
          onMouseDown={(e) => e.preventDefault()}
          title="Remover cor do texto"
          type="button"
        >
          ×
        </button>
      </div>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-stone-300" />

      {/* Marcador de texto (background-color) */}
      <div aria-label="Marcador de texto" className="flex items-center gap-1" role="group">
        <label
          className="toolbar-chip relative flex items-center gap-1 overflow-hidden px-1.5"
          title="Escolher cor do marcador de texto"
        >
          <svg
            aria-hidden="true"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path d="m9 11-6 6v3h9l3-3" />
            <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
          </svg>
          <span
            className="h-2.5 w-2.5 rounded-sm border border-stone-300"
            style={{ backgroundColor: activeHighlight }}
          />
          <input
            aria-label="Seletor de cor do marcador de texto"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => applyHighlight(e.target.value)}
            type="color"
            value={activeHighlight}
          />
        </label>

        {HIGHLIGHT_SWATCHES.map((swatch) => (
          <button
            aria-label={`Aplicar marcador ${swatch}`}
            className="h-4 w-4 cursor-pointer rounded-sm border border-stone-300 transition-transform hover:scale-110"
            key={swatch}
            onClick={() => applyHighlight(swatch)}
            onMouseDown={(e) => e.preventDefault()}
            style={{ backgroundColor: swatch }}
            title={`Marca-texto ${swatch}`}
            type="button"
          />
        ))}

        <button
          aria-label="Remover marcador de texto"
          className="toolbar-chip min-w-5 px-1 text-[11px] text-stone-500"
          onClick={() => applyHighlight(null)}
          onMouseDown={(e) => e.preventDefault()}
          title="Remover marcador de texto"
          type="button"
        >
          ×
        </button>
      </div>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-stone-300" />

      <button
        className="toolbar-chip font-mono text-xs"
        onClick={() => insertFormulaInline("mjx-inline")}
        onMouseDown={(e) => e.preventDefault()}
        title="Inserir caixa inline MathJax (\(...\))"
        type="button"
      >
        {"\\(\\)"}
      </button>
      <button
        className="toolbar-chip font-mono text-xs"
        onClick={() => insertFormulaBlock("mjx-block")}
        onMouseDown={(e) => e.preventDefault()}
        title="Inserir bloco MathJax (\[...\])"
        type="button"
      >
        {"\\[\\]"}
      </button>

      {typstEnabled ? (
        <>
          <button
            className="toolbar-chip font-mono text-xs text-teal-800 hover:bg-teal-50"
            onClick={() => insertFormulaInline("typst-inline")}
            onMouseDown={(e) => e.preventDefault()}
            title="Inserir caixa inline Typst ($math$)"
            type="button"
          >
            {"$"}
          </button>
          <button
            className="toolbar-chip font-mono text-xs text-teal-800 hover:bg-teal-50"
            onClick={() => insertFormulaBlock("typst-math-block")}
            onMouseDown={(e) => e.preventDefault()}
            title="Inserir bloco matemático Typst ($ math $)"
            type="button"
          >
            {"$ $"}
          </button>
          <button
            className="toolbar-chip font-mono text-xs text-teal-800 hover:bg-teal-50"
            onClick={() => insertFormulaBlock("typst-doc")}
            onMouseDown={(e) => e.preventDefault()}
            title="Inserir bloco de documento Typst ($$ ... $$)"
            type="button"
          >
            {"$$ $$"}
          </button>
        </>
      ) : null}

      <button
        className="toolbar-chip font-mono text-xs"
        onClick={() => wrapWithDelimiters("{{c1::", "}}")}
        title="Inserir omissão Cloze e posicionar o cursor dentro"
        type="button"
      >
        Cloze
      </button>

      <div className="relative">
        <button
          className="toolbar-chip text-xs"
          onClick={() => setMediaMenuOpen((prev) => !prev)}
          onMouseDown={(e) => e.preventDefault()}
          title="Inserir referência de mídia (ou digite @ no editor)"
          type="button"
        >
          @ Mídia
        </button>

        {mediaMenuOpen ? (
          <div className="absolute top-full left-0 z-30 mt-1 max-h-52 w-60 overflow-y-auto rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg">
            {media.length === 0 ? (
              <p className="m-0 p-2 text-[11px] text-stone-500">
                Nenhuma mídia na biblioteca. Faça upload na barra lateral esquerda.
              </p>
            ) : (
              media.map((asset) => (
                <button
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-stone-700 hover:bg-stone-100"
                  key={asset.id}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMediaToken(asset.filename);
                  }}
                  type="button"
                >
                  <span className="truncate font-mono">{asset.filename}</span>
                </button>
              ))
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function LexicalFieldEditor({
  id,
  label,
  media = [],
  onChange,
  onEditorFocus,
  placeholder,
  typstEnabled = false,
  value,
}: LexicalFieldEditorProps) {
  const lastEmittedRef = useRef<string>("");

  const initialConfig = {
    namespace: `apc-editor-${id}`,
    nodes: [FormulaBlockNode, FormulaInlineNode],
    onError: (error: Error) => {
      console.error("Lexical editor error:", error);
    },
    theme: {
      paragraph: "m-0 mb-1.5 last:mb-0",
      text: {
        bold: "font-semibold",
        code: "rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.9em] text-stone-800",
        italic: "italic",
        underline: "underline",
      },
    },
  };

  function handleChange(
    editorState: EditorState,
    editor: Parameters<typeof $generateHtmlFromNodes>[0],
    tags: Set<string>,
  ) {
    if (tags.has("external-sync")) {
      return;
    }
    editorState.read(() => {
      const html = $generateHtmlFromNodes(editor, null);
      const normalized = html === "<p><br></p>" || html === "<p></p>" ? "" : html;
      lastEmittedRef.current = normalized;
      onChange(normalized);
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold uppercase tracking-wide text-stone-500" htmlFor={id}>
        {label}
      </label>
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white transition-colors focus-within:border-stone-400">
        <LexicalComposer initialConfig={initialConfig}>
          <LexicalToolbar media={media} typstEnabled={typstEnabled} />
          <div className="relative min-h-28 px-3.5 py-3 text-sm leading-relaxed text-stone-900">
            <RichTextPlugin
              contentEditable={
                <ContentEditable aria-label={label} className="min-h-20 outline-none" id={id} />
              }
              ErrorBoundary={LexicalErrorBoundary}
              placeholder={
                <div className="pointer-events-none absolute top-3 left-3.5 text-sm text-stone-400">
                  {placeholder}
                </div>
              }
            />
            <MediaAutocompletePlugin media={media} />
          </div>
          <HistoryPlugin />
          <OnChangePlugin ignoreSelectionChange onChange={handleChange} />
          <ActiveEditorPlugin onEditorFocus={onEditorFocus} />
          <AutoConvertFormulaPlugin />
          <SyntaxHighlightPlugin />
          <SyncExternalValuePlugin lastEmittedRef={lastEmittedRef} value={value} />
        </LexicalComposer>
      </div>
    </div>
  );
}
