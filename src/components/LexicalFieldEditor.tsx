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
  $createTextNode,
  $getRoot,
  $getSelection,
  $insertNodes,
  $isRangeSelection,
  FORMAT_TEXT_COMMAND,
  type EditorState,
  type TextFormatType,
} from "lexical";
import { useEffect, useRef, useState } from "react";

interface LexicalFieldEditorProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  typstEnabled?: boolean;
  onChange: (html: string) => void;
}

const COLOR_SWATCHES = [
  "#1c1917", // stone-900
  "#dc2626", // red-600
  "#d97706", // amber-600
  "#059669", // emerald-600
  "#2563eb", // blue-600
  "#7c3aed", // violet-600
] as const;

function SyncExternalValuePlugin({
  value,
  lastEmittedRef,
}: {
  value: string;
  lastEmittedRef: React.MutableRefObject<string>;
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

        const parser = new DOMParser();
        const htmlInput =
          value.includes("<p") || value.includes("<div")
            ? value
            : `<p>${value.replace(/\n/g, "<br>")}</p>`;
        const dom = parser.parseFromString(htmlInput, "text/html");
        const nodes = $generateNodesFromDOM(editor, dom);
        $insertNodes(nodes);
      },
      { tag: "external-sync" },
    );
  }, [editor, lastEmittedRef, value]);

  return null;
}

function LexicalToolbar({ typstEnabled }: { typstEnabled: boolean }) {
  const [editor] = useLexicalComposerContext();
  const [activeColor, setActiveColor] = useState("#dc2626");

  function format(type: TextFormatType) {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, type);
    editor.focus();
  }

  function applyColor(color: string | null) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        $patchStyleText(selection, { color });
      }
    });
    if (color) setActiveColor(color);
    editor.focus();
  }

  function wrapWithDelimiters(prefix: string, suffix: string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        const selectedText = selection.getTextContent();
        const textToInsert = `${prefix}${selectedText}${suffix}`;
        selection.insertText(textToInsert);

        // Move caret immediately inside the delimiters when nothing was selected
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

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-stone-200 bg-stone-50 px-2.5 py-1.5">
      <button
        type="button"
        title="Negrito"
        onClick={() => format("bold")}
        className="toolbar-chip font-bold"
      >
        B
      </button>
      <button
        type="button"
        title="Itálico"
        onClick={() => format("italic")}
        className="toolbar-chip italic"
      >
        I
      </button>
      <button
        type="button"
        title="Sublinhado"
        onClick={() => format("underline")}
        className="toolbar-chip underline"
      >
        U
      </button>
      <button
        type="button"
        title="Código inline"
        onClick={() => format("code")}
        className="toolbar-chip font-mono"
      >
        {"</>"}
      </button>

      <span className="mx-1 h-4 w-px bg-stone-300" aria-hidden="true" />

      {/* Seletor de cor */}
      <div className="flex items-center gap-1" role="group" aria-label="Cor do texto">
        <label
          title="Escolher cor personalizada"
          className="toolbar-chip relative flex items-center gap-1 overflow-hidden px-1.5"
        >
          <span className="text-[11px] font-semibold">A</span>
          <span
            className="h-2.5 w-2.5 rounded-sm border border-stone-300"
            style={{ backgroundColor: activeColor }}
          />
          <input
            type="color"
            value={activeColor}
            onChange={(e) => applyColor(e.target.value)}
            aria-label="Seletor de cor do texto"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        {COLOR_SWATCHES.map((swatch) => (
          <button
            key={swatch}
            type="button"
            title={`Cor ${swatch}`}
            aria-label={`Aplicar cor ${swatch}`}
            onClick={() => applyColor(swatch)}
            className="h-4 w-4 cursor-pointer rounded-full border border-stone-300 transition-transform hover:scale-110"
            style={{ backgroundColor: swatch }}
          />
        ))}

        <button
          type="button"
          title="Remover cor do texto"
          onClick={() => applyColor(null)}
          className="toolbar-chip px-1.5 text-[11px] text-stone-500"
        >
          Limpar cor
        </button>
      </div>

      <span className="mx-1 h-4 w-px bg-stone-300" aria-hidden="true" />

      <button
        type="button"
        title="Inserir bloco inline MathJax e posicionar o cursor dentro"
        onClick={() => wrapWithDelimiters("\\(", "\\)")}
        className="toolbar-chip font-mono text-xs"
      >
        {"\\(\\)"}
      </button>
      <button
        type="button"
        title="Inserir bloco display MathJax e posicionar o cursor dentro"
        onClick={() => wrapWithDelimiters("\\[", "\\]")}
        className="toolbar-chip font-mono text-xs"
      >
        {"\\[\\]"}
      </button>

      {typstEnabled ? (
        <>
          <button
            type="button"
            title="Inserir fórmula Typst inline ($$...$$) e posicionar o cursor dentro"
            onClick={() => wrapWithDelimiters("$$", "$$")}
            className="toolbar-chip font-mono text-xs text-teal-800 hover:bg-teal-50"
          >
            {"$$"}
          </button>
          <button
            type="button"
            title="Inserir bloco Typst ($$ ... $$) e posicionar o cursor dentro"
            onClick={() => wrapWithDelimiters("$$\n", "\n$$")}
            className="toolbar-chip font-mono text-xs text-teal-800 hover:bg-teal-50"
          >
            {"$$ $$"}
          </button>
        </>
      ) : null}

      <button
        type="button"
        title="Inserir omissão Cloze e posicionar o cursor dentro"
        onClick={() => wrapWithDelimiters("{{c1::", "}}")}
        className="toolbar-chip font-mono text-xs"
      >
        Cloze
      </button>
    </div>
  );
}

export function LexicalFieldEditor({
  id,
  label,
  value,
  placeholder,
  typstEnabled = false,
  onChange,
}: LexicalFieldEditorProps) {
  const lastEmittedRef = useRef<string>("");

  const initialConfig = {
    namespace: `apc-editor-${id}`,
    onError: (error: Error) => {
      console.error("Lexical editor error:", error);
    },
    theme: {
      paragraph: "m-0 mb-1.5 last:mb-0",
      text: {
        bold: "font-semibold",
        italic: "italic",
        underline: "underline",
        code: "rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.9em] text-stone-800",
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
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </label>
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white transition-colors focus-within:border-stone-400">
        <LexicalComposer initialConfig={initialConfig}>
          <LexicalToolbar typstEnabled={typstEnabled} />
          <div className="relative min-h-28 px-3.5 py-3 text-sm leading-relaxed text-stone-900">
            <RichTextPlugin
              contentEditable={
                <ContentEditable id={id} className="min-h-20 outline-none" aria-label={label} />
              }
              placeholder={
                <div className="pointer-events-none absolute top-3 left-3.5 text-sm text-stone-400">
                  {placeholder}
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
          </div>
          <HistoryPlugin />
          <OnChangePlugin onChange={handleChange} ignoreSelectionChange />
          <SyncExternalValuePlugin value={value} lastEmittedRef={lastEmittedRef} />
        </LexicalComposer>
      </div>
    </div>
  );
}
