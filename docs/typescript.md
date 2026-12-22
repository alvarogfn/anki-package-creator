# TypeScript

`strict: true` e `tsc -b` limpo são o piso: `npm run typecheck` roda `tsc -b` e não pode sobrar
erro. E **zero `any`** — inclusive em testes, quando houver suíte.

As configurações também mantêm `erasableSyntaxOnly: true`, `noUnusedLocals: true`,
`noUnusedParameters: true` e `noFallthroughCasesInSwitch: true`: evite `enum`, `namespace` com
runtime e parameter properties, e não deixe variáveis, parâmetros ou cases soltos.

## Dado externo é `unknown`

Tudo que vem de fora do processo — IndexedDB (`localforage`), backup JSON, importação de
`.apkg`/`.colpkg`, `localStorage`, `FileReader`, `postMessage` — entra como `unknown` e é
validado/estreitado antes de virar tipo de domínio. `as` só depois da checagem: cast cego desliga
justamente a proteção que o `unknown` dá.

Neste projeto, a validação estrutural principal fica em [`src/lib/schemas.ts`](../src/lib/schemas.ts)
com **Zod** (`CardSchema`, `CustomNoteTypeSchema`, `MediaAssetSchema`, etc.):

```ts
import { CardSchema, type StudyCard } from "./schemas";

const parseCard = (raw: unknown): StudyCard | null => {
  const result = CardSchema.safeParse(raw);
  return result.success ? result.data : null;
};
```

Para checagens pontuais onde um schema Zod seria exagero, use type guards explícitos:

```ts
const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const asText = (value: unknown): string | undefined => {
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const toNumber = (value: unknown): number | null => {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};
```

`parseFloat` e `Number.isFinite` convertem o que chega sem inventar valor: quando o dado não serve,
o retorno é `null`/`undefined` e quem chamou trata o caso.

## Imports e módulos

Com `verbatimModuleSyntax: true`, tipo não viaja no import de valor:

```ts
// ✗ o tipo some no emit e sobra import sem binding de runtime
import { StudyCard, formatCardPreview } from "../lib/cards";

// ✓
import { formatCardPreview } from "../lib/cards";
import type { StudyCard } from "../lib/schemas";
```

Com `moduleDetection: "force"`, cada arquivo é tratado como módulo isolado e precisa fazer sentido
sozinho, sem depender de elisão de tipo. Reexport de tipo usa `export type`.

`moduleResolution: "bundler"` resolve `exports`/`imports` do `package.json`. A opção
`allowImportingTsExtensions` já está ativa em `tsconfig.app.json` e `tsconfig.node.json`, embora o
código atual ainda importe sem extensão (`.ts`/`.tsx`).

## Aliases

Atualmente o projeto **não** possui aliases de caminho configurados em `tsconfig.app.json` nem em
`vite.config.ts`: os imports usam caminhos relativos.

A estrutura real de `src/` hoje é:

- `src/components/` — componentes de UI e modais;
- `src/layouts/` — layouts de rota;
- `src/lib/` — schemas Zod, persistência (`localforage`), MathJax, Typst, Shiki, import/export `.apkg`/`.colpkg`;
- `src/pages/` — páginas de rota (`HomePage`, `AboutPage`).

> Nota: se decidirmos configurar aliases (ex.: `components/*`, `lib/*`, `pages/*`, `layouts/*`),
> será preciso atualizar `tsconfig.app.json` e `vite.config.ts` juntos e documentar aqui.

## Constantes de módulo

Valor estável vira constante no topo do módulo, não literal repetido nem estado:

```ts
export const DEFAULT_TYPST_HEADER = `#set page(width: auto, height: auto, margin: 0.35em, fill: none)
#set text(size: 11pt)

#import "@preview/lilaq:0.6.0" as lq
#import "@preview/cetz:0.5.2"
#import "@preview/cetz-plot:0.1.4": plot, chart`;
```

## Contratos explícitos

Todo contrato público tem tipo nomeado e exportado:

- Props de componente: `interface <ComponentName>Props`.
- Hooks (quando criados em `src/hooks/`): `<Hook>Params` para a entrada e `<Hook>Return` para o
  retorno.
- Como o app é **front-end only** (sem backend próprio), não há contratos de API HTTP.

```ts
export interface UsePaginationParams {
  readonly pageSize: number;
  readonly total: number;
}

export interface UsePaginationReturn {
  readonly page: number;
  readonly setPage: (page: number) => void;
}

export function usePagination({ pageSize, total }: UsePaginationParams): UsePaginationReturn {
  // ...
}
```

Toda função exportada anota o retorno: `ReactNode` em componente, `Promise<void>` em assíncrona sem
payload útil, `string`/`number` em util. Sem isso o retorno vira detalhe interno e quebra quem
consome sem aviso.

## Project References (`tsconfig.json`)

O `tsconfig.json` raiz orquestra duas referências isoladas:

- `tsconfig.app.json` — código de aplicação em `src/` (`types: ["vite/client"]`);
- `tsconfig.node.json` — configurações de build/tooling (`vite.config.ts`, `uno.config.ts`,
  `types: ["node"]`).

Valide sempre os dois alvos juntos via `npm run typecheck` (`tsc -b`). Ainda não há suíte de testes
nem `tsconfig.test.json` configurados neste repositório.
