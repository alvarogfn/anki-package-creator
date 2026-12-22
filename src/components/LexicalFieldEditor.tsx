import { $generateHtmlFromNodes, $generateNodesFromDOM } from "@lexical/html";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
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
import { useEffect, useRef } from "react";

interface LexicalFieldEditorProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (html: string) => void;
}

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

function LexicalToolbar() {
  const [editor] = useLexicalComposerContext();

  function format(type: TextFormatType) {
    editor.dispatchCommand(FORMAT_TEXT_COMMAND, type);
    editor.focus();
  }

  function insertSnippet(snippet: string) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        selection.insertText(snippet);
      } else {
        $getRoot().append($createTextNode(snippet));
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
        title="Código inline"
        onClick={() => format("code")}
        className="toolbar-chip font-mono"
      >
        {"</>"}
      </button>
      <span className="mx-1 h-4 w-px bg-stone-300" aria-hidden="true" />
      <button
        type="button"
        title="Inserir fórmula inline MathJax"
        onClick={() => insertSnippet("\\(x^2 + y^2 = r^2\\)")}
        className="toolbar-chip font-mono text-xs"
      >
        {"\\(…\\)"}
      </button>
      <button
        type="button"
        title="Inserir fórmula em bloco MathJax"
        onClick={() => insertSnippet("\\[\\int_0^1 x\\,dx = \\frac{1}{2}\\]")}
        className="toolbar-chip font-mono text-xs"
      >
        {"\\[…\\]"}
      </button>
      <button
        type="button"
        title="Inserir omissão Cloze"
        onClick={() => insertSnippet("{{c1::texto}}")}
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
          <LexicalToolbar />
          <div className="relative min-h-32 px-3.5 py-3 text-sm leading-relaxed text-stone-900">
            <RichTextPlugin
              contentEditable={
                <ContentEditable id={id} className="min-h-24 outline-none" aria-label={label} />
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
