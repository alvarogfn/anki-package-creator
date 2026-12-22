# Componentização

Para padrões de modularização, slots de renderização e separação entre contrato, comportamento e
estilos, veja [component-architecture.md](./component-architecture.md).

## Uma responsabilidade por componente

Se um trecho de JSX tem responsabilidade visual ou funcional própria — modal, card, barra lateral,
editor, preview, botão de ação, item de lista — ele vira um componente. Evite manter blocos grandes
ou repetitivos montados diretamente dentro das páginas (`src/pages/`).

Hoje o projeto mantém arquivos planos em PascalCase:

```text
src/
├── components/
│   ├── BackupModal.tsx
│   ├── CardContextMenu.tsx
│   ├── CardPreview.tsx
│   ├── FieldPreviewBox.tsx
│   ├── FormulaEditorNodes.tsx
│   ├── FormulaEditorWidgets.tsx
│   ├── HighlightedTextarea.tsx
│   ├── HistoryModal.tsx
│   ├── LexicalFieldEditor.tsx
│   ├── MediaLibraryPane.tsx
│   ├── MediaPreviewModal.tsx
│   ├── Modal.tsx
│   ├── NoteTypesModal.tsx
│   ├── PreviewCssModal.tsx
│   ├── ShikiCodeEditor.tsx
│   ├── ThemeToggle.tsx
│   ├── TypstConfigModal.tsx
│   └── TypstToggle.tsx
├── layouts/
│   └── RootLayout.tsx
├── lib/
│   ├── apkg.ts
│   ├── backup.ts
│   ├── mathjax.ts
│   ├── mediaStorage.ts
│   ├── notetypeImport.ts
│   ├── schemas.ts
│   ├── seo.ts
│   ├── storage.ts
│   ├── syntaxHighlight.ts
│   ├── templateRenderer.ts
│   └── typst.ts
└── pages/
    ├── AboutPage.tsx
    ├── HomePage.tsx
    └── NotFoundPage.tsx
```

**Direção futura:** os componentes novos e refatorados migrarão gradualmente para subpastas por
componente (`src/components/<nome>/<nome>.tsx` ou `src/pages/<rota>/components/<nome>/<nome>.tsx`),
seguindo `kebab-case` conforme [`docs/naming-conventions.md`](./naming-conventions.md), com `styles.ts`,
`types.ts` e spec colada ao lado quando aplicável.

## Inventário obrigatório antes de criar UI

Antes de escrever qualquer JSX novo:

1. Inspecionar `src/components/` para reutilizar componentes existentes (`Modal`, `ShikiCodeEditor`,
   `LexicalFieldEditor`, `CardPreview`, `FieldPreviewBox`, `ThemeToggle`, etc.).
2. Inspecionar [`uno.config.ts`](../uno.config.ts) e [`src/index.css`](../src/index.css) para
   reutilizar cores, shortcuts e variáveis de tema (claro e escuro).
3. Verificar [`package.json`](../package.json) para usar as bibliotecas já instaladas
   (`@floating-ui/react`, `lexical`, `mathjax-full`, `@myriaddreamin/typst.ts`, `shiki`,
   `localforage`, `zod`, `ankipack`, `sql.js`) em vez de reimplementar comportamento manualmente.

Evite criar um elemento estilizado do zero se já existir componente, variável de tema ou biblioteca
equivalente no projeto.

## Onde o componente vive

- **Componentes reutilizáveis de UI e modais** (ex.: `Modal`, `ThemeToggle`, `ShikiCodeEditor`):
  ficam em `src/components/`.
- **Layouts de rota**: ficam em `src/layouts/`.
- **Páginas de rota**: ficam em `src/pages/`.
- **Lógica de domínio e utilitários sem React**: ficam em `src/lib/`.

Se um componente de página crescer demais e não for reutilizado em outra rota, mantenha-o bem
isolado em `src/components/` (ou, se preferir no futuro, em `src/pages/<rota>/components/`).

## Protocolo de ingestão do Google Stitch

Código HTML/Tailwind gerado pelo Google Stitch é apenas referência visual e **nunca deve ser colado
diretamente em páginas ou componentes**. Ao implementar uma tela ou seção vinda do Stitch:

1. **Mapeamento para componentes e estilos existentes**: substituir estilos visuais do Stitch por
   componentes React e utilitários UnoCSS / variáveis de tema já definidos em `uno.config.ts` e
   `src/index.css`, respeitando tema claro e escuro.
2. **Decomposição em componentes**: quebrar o layout do Stitch em componentes reutilizáveis antes de
   montar a página.
3. **Deduplicação imediata**: se dois ou mais elementos compartilham estrutura HTML ou padrão
   visual semântico (superfície, borda, sombra, padding, tipografia), extrair imediatamente para um
   componente com variantes tipadas.
4. **Idioma**: manter todos os textos visíveis em português (`pt-BR`) consistentes com o restante do
   app (ainda não há `i18next` configurado).

## Limites de complexidade em páginas (`*Page.tsx`)

Arquivos de página atuam como orquestradores de estado local, persistência (`localforage`),
handlers e composição macro de seções:

- **Evite "utility soup" em páginas**: classes utilitárias em `*Page.tsx` devem se restringir a
  layout macro (ex.: `flex`, `grid`, `gap-*`, `max-w-*`, `mx-auto`, espaçamento entre seções).
  Estilização visual granular pertence aos componentes encapsulados.
- **Limiar de extração**: qualquer bloco JSX com mais de 20 linhas ou qualquer padrão de aparência
  repetido 2 ou mais vezes é um bom candidato a virar componente.

## Contrato do componente

- Props em `interface` exportada `<ComponentName>Props`, com campos `readonly` em ordem alfabética.
- Retorno tipado como `ReactNode`.
- `data-testid` estável quando o componente for alvo de testes automatizados.
- Variações visuais são modeladas por props semânticas (`variant`, `size`), evitando repasse de
  classes de cor, borda ou padding via `className` pelo consumidor. A prop `className` externa fica
  reservada para ajuste de posicionamento/layout no pai (`mt-*`, `w-full`, `col-span-*`).
