# React

## Funções fora do componente

Se a função não depende do ciclo de vida do componente — nem de estado, props, contexto ou hooks —
ela fica **fora** do componente.

```tsx
// ✗ recriada a cada render, sem precisar de nada do componente
export function CopyButton() {
  const copy = (text: string): Promise<void> => navigator.clipboard.writeText(text);
  // ...
}

// ✓ função no topo do módulo ou em src/lib/
function copyText(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}
```

Se não der para generalizar em `src/lib/`, a função fica logo acima do componente, no mesmo
arquivo.

## Regras de renderização e ordenação

O [`oxlint.config.ts`](../oxlint.config.ts) executa `react-perf` em `src/**/*.tsx` e
`eslint-plugin-perfectionist` em todo o código:

- **Evite alocações inline em props JSX**: não passe objetos (`style={{ ... }}`), arrays
  (`items={[...]}`), arrow functions (`onClick={() => ...}`) ou elementos JSX pesados diretamente
  como prop quando o filho for memoizado ou renderizar em lista. Extraia para constantes no topo do
  módulo ou estabilize com `useMemo` e `useCallback`.
- **Ordenação alfabética**: props JSX, campos de `interface`, propriedades de `type`, chaves de
  objetos literais, membros de union types e exports devem seguir ordem alfabética sempre que
  possível.

## Props e declaração de componentes

Toda prop tem `interface` exportada, nomeada `<ComponentName>Props`. Quando o componente tem um
elemento natural, derive as props dele com `ComponentPropsWithRef` e some só o que é específico do
componente. Todo componente exportado anota o retorno como `ReactNode`; declare com `function`, sem
export na declaração, e exporte no final do arquivo.

```tsx
import type { ComponentPropsWithRef, ReactNode } from "react";

export interface IconButtonProps extends ComponentPropsWithRef<"button"> {
  readonly active?: boolean;
}

function IconButton({ active = false, className, ...props }: IconButtonProps): ReactNode {
  return (
    <button
      {...props}
      className={active ? `is-active ${className ?? ""}` : className}
      type={props.type ?? "button"}
    />
  );
}

export { IconButton };
```

```tsx
// ✗ props inline, arrow function, sem nome no tipo
export const IconButton = ({ className }: { className?: string }) => ...;

// ✓ prop customizada com nome de nativa: omita a nativa antes de estender
export interface SearchBoxProps extends Omit<ComponentPropsWithRef<"div">, "onChange"> {
  readonly onChange?: (value: string) => void;
}
```

Se uma prop customizada tem o mesmo nome de uma nativa com assinatura diferente (ex.: `onChange`),
remova a nativa com `Omit` antes de estender o tipo.

Sem elemento natural (ex.: um componente que só devolve um fragmento), a interface estende
`ComponentPropsWithRef<"div">` ou o elemento mais próximo.

O `export { Nome };` no final vale para componentes em `src/components/`. Páginas em `src/pages/`
seguem as convenções de rota do React Router.

## Variantes em primitivos de UI

Quando um componente tem variantes visuais (ex.: botões, badges, cards), modele-as via union types
ordenados alfabeticamente e mantenha o mapeamento de classes fora do JSX (ex.: constante no topo do
módulo).

O projeto utiliza **UnoCSS** e **não** tem o pacote `cva` instalado hoje. Se `cva` for adicionado no
futuro, as classes de variante podem ficar concentradas em um `styles.ts` ao lado do componente.

## Primitivos de bibliotecas instaladas

Não reimplemente comportamento que já possui dependência no [`package.json`](../package.json):

- **Overlays, tooltips, popovers e modais**: usar `@floating-ui/react` encapsulado em componentes
  React. Evite posicionamento manual ou listeners globais de clique/resize.
- **Editor rich text**: usar `lexical` (`@lexical/react`, `@lexical/html`, `@lexical/selection`).
- **Fórmulas e código**: usar `mathjax-full` (MathJax), `@myriaddreamin/typst.ts` (Typst) e `shiki`
  (syntax highlight).
- **Persistência e validação**: usar `localforage` (IndexedDB) e `zod` (`src/lib/schemas.ts`).
- **Pacotes Anki**: usar `ankipack` e `sql.js`.

## Ambiente de execução (SPA client-only)

O projeto é uma **SPA 100% client-side** (Vite + `createBrowserRouter`, hospedada no GitHub Pages),
sem SSR. Ainda assim, mantenha acesso a APIs de navegador (`window`, `document`, `navigator`,
`localStorage`, `localforage`) isolado em hooks, event handlers, `useEffect` ou módulos de
`src/lib/`, para facilitar manutenção e futuros testes.

## Contrato Fail-Safe dos hooks

Hook de dados não lança: devolve sempre o mesmo shape, com erro como estado.

```tsx
import type { StudyCard } from "../lib/schemas";

export interface UseWorkspaceCardsResult {
  readonly data: StudyCard[] | null;
  readonly error: string | null;
  readonly loading: boolean;
}
```

O componente consome `{ data, error, loading }` e decide o que renderizar: mensagem vazia enquanto
não há dado, erro quando `error` não é `null`, indicador de carregamento durante o loading. Nunca
`try/catch` no JSX e nunca `throw` dentro de hook de dados — exceção vira estado, não some no meio
do render.

## Componentes apresentacionais

Componente recebe dados e callbacks por props: evita acessar `localforage`, parsear `.apkg`/`.colpkg`
ou ler URL diretamente quando isso pode ser resolvido pela página (`src/pages/`).

Variação vem por composição, variantes semânticas tipadas e callbacks (`onClick`, `onDelete`,
`onSelect`), não por múltiplas flags booleanas que trocam o desenho por dentro. A página passa
handlers estáveis com `useCallback`.

```tsx
import type { ReactNode } from "react";

import type { StudyCard } from "../lib/schemas";

export interface CardListItemProps {
  readonly card: StudyCard;
  readonly onDelete: (id: string) => void;
  readonly onSelect: (id: string) => void;
  readonly selected: boolean;
}

function CardListItem({ card, onDelete, onSelect, selected }: CardListItemProps): ReactNode {
  // ...
}

export { CardListItem };
```

## Listas

Chave estável, nunca o índice. Item com identidade no domínio usa `card.id` (ou `asset.id` para
mídias):

```tsx
{
  cards.map((card) => (
    <CardListItem
      card={card}
      key={card.id}
      onDelete={handleDelete}
      onSelect={handleSelect}
      selected={card.id === selectedId}
    />
  ));
}
```

Se alguma lista crescer a ponto de precisar de virtualização, podemos avaliar a adição de
`react-virtuoso` (ainda não instalado).

## Estado local e cálculo

- Estado local é só de UI isolada (ex.: estado de erro no carregamento de preview de mídia).
- Estado de UI reutilizável da página pode viver em hook próprio quando criado (hoje ainda não há
  pasta `src/hooks/`).
- Cálculo derivado e caro (ex.: renderização de SVG MathJax/Typst, parsing, filtros) vai para
  `useMemo`; nada de parse ou conta pesada no meio do JSX.
- Falha isolada por seção: prefira `ErrorBoundary` em seções sujeitas a erro de render/parsing.

## Helpers

Quando a função pode ser generalizada, ela vai para `src/lib/`, com parâmetros explícitos e nome que
diz o que faz (ex.: `formatAnkiHtml`, `cleanHtmlForAnki`).

Helper deve ser puro no sentido de não modificar o estado da aplicação fora dele (não disparar
notificações de UI nem depender de React). Ele não usa hooks: quem chama passa os valores
necessários.

## Textos

Hoje o projeto **não** usa `i18next`/`useTranslation`: toda a interface está diretamente em
português (`pt-BR`). Caso internacionalização seja adicionada no futuro, este guia deve ser
atualizado com o padrão adotado.

## Código

Proibido adicionar comentários narrativos explicando implementação, rotas ou layout de UI.
JSDoc/TSDoc é restrito a contratos de utilitários e módulos reutilizáveis — siga
[`docs/comments.md`](./comments.md).
