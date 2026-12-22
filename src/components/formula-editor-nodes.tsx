import { type ReactNode } from "react";

import {
  DecoratorNode,
  type DOMExportOutput,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";

import {
  FormulaBlockWidget,
  FormulaInlineWidget,
  type FormulaBlockKind,
  type FormulaInlineKind,
} from "components/formula-editor-widgets";

export type { FormulaBlockKind, FormulaInlineKind };

type SerializedFormulaBlockNode = Spread<
  {
    code: string;
    kind: FormulaBlockKind;
  },
  SerializedLexicalNode
>;

type SerializedFormulaInlineNode = Spread<
  {
    code: string;
    kind: FormulaInlineKind;
  },
  SerializedLexicalNode
>;

export class FormulaBlockNode extends DecoratorNode<ReactNode> {
  __autoFocus: boolean;
  __code: string;
  __kind: FormulaBlockKind;

  constructor(kind: FormulaBlockKind, code = "", autoFocus = false, key?: NodeKey) {
    super(key);
    this.__kind = kind;
    this.__code = code;
    this.__autoFocus = autoFocus;
  }

  static clone(node: FormulaBlockNode): FormulaBlockNode {
    return new FormulaBlockNode(node.__kind, node.__code, node.__autoFocus, node.__key);
  }

  static getType(): string {
    return "formula-block";
  }

  static importJSON(serializedNode: SerializedFormulaBlockNode): FormulaBlockNode {
    return new FormulaBlockNode(serializedNode.kind, serializedNode.code, false);
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const el = document.createElement("div");
    el.className = "my-1";
    return el;
  }

  decorate(): ReactNode {
    return (
      <FormulaBlockWidget
        autoFocus={this.__autoFocus}
        initialCode={this.__code}
        kind={this.__kind}
        nodeKey={this.getKey()}
      />
    );
  }

  exportDOM(): DOMExportOutput {
    const p = document.createElement("p");
    if (this.__kind === "mjx-block") {
      p.textContent = `\\[${this.__code}\\]`;
    } else if (this.__kind === "typst-math-block") {
      p.textContent = `$ ${this.__code} $`;
    } else {
      p.textContent = `$$\n${this.__code}\n$$`;
    }
    return { element: p };
  }

  exportJSON(): SerializedFormulaBlockNode {
    return {
      ...super.exportJSON(),
      code: this.__code,
      kind: this.__kind,
      type: "formula-block",
      version: 1,
    };
  }

  isInline(): false {
    return false;
  }

  setCode(code: string) {
    const writable = this.getWritable();
    writable.__code = code;
    writable.__autoFocus = false;
  }

  updateDOM(): false {
    return false;
  }
}

export class FormulaInlineNode extends DecoratorNode<ReactNode> {
  __autoFocus: boolean;
  __code: string;
  __kind: FormulaInlineKind;

  constructor(kind: FormulaInlineKind, code = "", autoFocus = false, key?: NodeKey) {
    super(key);
    this.__kind = kind;
    this.__code = code;
    this.__autoFocus = autoFocus;
  }

  static clone(node: FormulaInlineNode): FormulaInlineNode {
    return new FormulaInlineNode(node.__kind, node.__code, node.__autoFocus, node.__key);
  }

  static getType(): string {
    return "formula-inline";
  }

  static importJSON(serializedNode: SerializedFormulaInlineNode): FormulaInlineNode {
    return new FormulaInlineNode(serializedNode.kind, serializedNode.code, false);
  }

  createDOM(_config: EditorConfig): HTMLElement {
    const el = document.createElement("span");
    el.className = "inline";
    return el;
  }

  decorate(): ReactNode {
    return (
      <FormulaInlineWidget
        autoFocus={this.__autoFocus}
        initialCode={this.__code}
        kind={this.__kind}
        nodeKey={this.getKey()}
      />
    );
  }

  exportDOM(): DOMExportOutput {
    const span = document.createElement("span");
    if (this.__kind === "mjx-inline") {
      span.textContent = `\\(${this.__code}\\)`;
    } else {
      span.textContent = `$${this.__code}$`;
    }
    return { element: span };
  }

  exportJSON(): SerializedFormulaInlineNode {
    return {
      ...super.exportJSON(),
      code: this.__code,
      kind: this.__kind,
      type: "formula-inline",
      version: 1,
    };
  }

  isInline(): true {
    return true;
  }

  setCode(code: string) {
    const writable = this.getWritable();
    writable.__code = code;
    writable.__autoFocus = false;
  }

  updateDOM(): false {
    return false;
  }
}

export function $createFormulaBlockNode(
  kind: FormulaBlockKind,
  code = "",
  autoFocus = false,
): FormulaBlockNode {
  return new FormulaBlockNode(kind, code, autoFocus);
}

export function $isFormulaBlockNode(
  node: LexicalNode | null | undefined,
): node is FormulaBlockNode {
  return node instanceof FormulaBlockNode;
}

export function $createFormulaInlineNode(
  kind: FormulaInlineKind,
  code = "",
  autoFocus = false,
): FormulaInlineNode {
  return new FormulaInlineNode(kind, code, autoFocus);
}

export function $isFormulaInlineNode(
  node: LexicalNode | null | undefined,
): node is FormulaInlineNode {
  return node instanceof FormulaInlineNode;
}
