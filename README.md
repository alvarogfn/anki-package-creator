# Anki Package Creator

Aplicação front-end React (100% client-side / SPA) configurada com React Router, UnoCSS, Oxlint e Oxfmt.

## Stack

- **React 19** + **Vite 8** + **TypeScript 7**
- **React Router 8** (Data Mode com `createBrowserRouter` e `RouterProvider` importados de `react-router`)
- **UnoCSS** (`presetWind4`, `transformerDirectives` e `transformerVariantGroup`)
- **Oxlint** (`.oxlintrc.json` com plugins `react`, `typescript` e `oxc`)
- **Oxfmt** (`.oxfmtrc.json`)

## Estrutura

```text
├── public/
│   └── favicon.svg
├── src/
│   ├── layouts/
│   │   └── RootLayout.tsx
│   ├── pages/
│   │   ├── AboutPage.tsx
│   │   ├── HomePage.tsx
│   │   └── NotFoundPage.tsx
│   ├── index.css
│   ├── main.tsx
│   ├── router.tsx
│   └── vite-env.d.ts
├── .oxfmtrc.json
├── .oxlintrc.json
├── index.html
├── package.json
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
├── uno.config.ts
└── vite.config.ts
```

## Scripts

```bash
npm install
npm run dev       # servidor de desenvolvimento
npm run lint      # análise estática com Oxlint
npm run lint:fix  # aplica correções automáticas do Oxlint
npm run fmt       # formatação com Oxfmt
npm run fmt:check # verifica formatação sem escrever arquivos
npm run typecheck # verificação de tipos (tsc -b)
npm run build     # typecheck + build de produção em dist/
npm run preview   # pré-visualiza o build gerado em dist/
```
