# Convenções de nomenclatura

## Arquivos e diretórios: kebab-case

> **Status atual:** hoje o código existente em `src/` ainda mistura **PascalCase** em
> `src/components/`, `src/pages/` e `src/layouts/` (ex.: `HomePage.tsx`, `CardPreview.tsx`,
> `RootLayout.tsx`) e **camelCase** em `src/lib/` (ex.: `mediaStorage.ts`, `notetypeImport.ts`).
> A regra `unicorn/filename-case` (`kebabCase`) já está configurada como `error` no
> [`oxlint.config.ts`](../oxlint.config.ts) para valer nos próximos passos de refatoração e nos
> arquivos novos.

Todo arquivo e diretório novo dentro de `src/` deve usar **kebab-case**: letras minúsculas, números
e hífens. Nomes de componentes, funções e tipos em PascalCase continuam normais — a regra vale para
o **caminho**, não para o identificador exportado.

```text
✓ src/pages/home/home-page.tsx
✓ src/components/card-preview.tsx
✓ src/lib/template-renderer.ts
✓ src/lib/syntax-highlight.ts

✗ src/pages/HomePage.tsx
✗ src/components/CardPreview.tsx
✗ src/lib/templateRenderer.ts
```

Sufixos de teste (`*.spec.tsx`, `*.test.ts`) e extensões extras fazem parte do sufixo, não do nome
base: `card-preview.spec.tsx` e `template-renderer.spec.ts` estão corretos.

### Exceções

- `index.ts` / `index.tsx` (barril de exports);
- arquivos de declaração (`*.d.ts`);
- arquivos de configuração na raiz (`oxlint.config.ts`, `oxfmt.config.ts`, `vite.config.ts`,
  `uno.config.ts`, etc.);
- arquivos estáticos em `public/`.

## Organização de pastas

Estrutura atual do repositório:

| Caminho           | Conteúdo                                                                              |
| ----------------- | ------------------------------------------------------------------------------------- |
| `src/pages/`      | Páginas de rota (`HomePage.tsx`, `AboutPage.tsx`, `NotFoundPage.tsx`).                |
| `src/layouts/`    | Layouts compartilhados entre rotas (`RootLayout.tsx`).                                |
| `src/components/` | Componentes reutilizáveis de UI, editor, preview e modais.                            |
| `src/lib/`        | Schemas Zod, persistência (`localforage`), MathJax, Typst, Shiki e `.apkg`/`.colpkg`. |

Pastas como `src/hooks/`, `src/icons/` e `src/utils/` não existem hoje. Como o app é **front-end
only**, não há camada `src/api/`.

Componentes usados exclusivamente por uma página podem ficar junto dela se a rota crescer; só
promova para `src/components/` quando surgir um segundo consumidor real.

## Aplicação automática

A regra `unicorn/filename-case` está configurada como `error` (`kebabCase`) em
[`oxlint.config.ts`](../oxlint.config.ts):

```bash
npm run lint
```

O [`oxfmt.config.ts`](../oxfmt.config.ts) formata apenas o conteúdo dos arquivos (`npm run fmt` /
`npm run fmt:check`) e não valida nomes de arquivo.
