import { Link } from "react-router";

import { usePageSeo } from "../lib/seo";

const STACK_ITEMS = [
  {
    name: "React 19 + Vite 8",
    detail: "Renderização 100% client-side (SPA) com TypeScript 7 e HMR instantâneo.",
  },
  {
    name: "React Router 8",
    detail: "Configurado em Data Mode via createBrowserRouter e RouterProvider.",
  },
  {
    name: "UnoCSS",
    detail: "Engine CSS atômica com presetWind4, transformerDirectives e transformerVariantGroup.",
  },
  {
    name: "Oxlint",
    detail: "Linter rápido com plugins react, typescript e oxc configurados em .oxlintrc.json.",
  },
  {
    name: "Oxfmt",
    detail: "Formatador compatível com Prettier configurado em .oxfmtrc.json.",
  },
] as const;

const SCRIPTS = [
  { command: "npm run dev", description: "Inicia o servidor de desenvolvimento local." },
  { command: "npm run lint", description: "Executa o Oxlint em todo o projeto." },
  { command: "npm run fmt", description: "Formata os arquivos com Oxfmt." },
  { command: "npm run fmt:check", description: "Valida a formatação sem alterar arquivos." },
  { command: "npm run typecheck", description: "Executa a verificação de tipos com tsc -b." },
  { command: "npm run build", description: "Valida tipos e gera o bundle de produção em dist/." },
] as const;

export function AboutPage() {
  usePageSeo({
    title: "Sobre o Anki Package Creator — Editor Web Anki Gratuito e Sem Anúncios",
    description:
      "Conheça a arquitetura 100% client-side do Anki Package Creator: React 19, Lexical, MathJax, Typst em SVG, IndexedDB e exportação .apkg no navegador.",
    canonicalPath: "/sobre",
  });

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-10">
      <div className="flex flex-col gap-3">
        <h1 className="m-0 text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
          Arquitetura do projeto
        </h1>
        <p className="m-0 text-base leading-relaxed text-stone-600">
          Visão geral da stack configurada e dos scripts disponíveis para desenvolvimento diário.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold tracking-tight text-stone-900">Stack principal</h2>
        <dl className="m-0 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-6">
          {STACK_ITEMS.map((item) => (
            <div key={item.name} className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-4">
              <dt className="text-sm font-semibold text-stone-900">{item.name}</dt>
              <dd className="m-0 text-sm text-stone-600 sm:col-span-2">{item.detail}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold tracking-tight text-stone-900">
          Scripts disponíveis
        </h2>
        <dl className="m-0 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white px-6">
          {SCRIPTS.map((script) => (
            <div key={script.command} className="grid gap-1 py-3.5 sm:grid-cols-3 sm:gap-4">
              <dt>
                <code className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-900">
                  {script.command}
                </code>
              </dt>
              <dd className="m-0 text-sm text-stone-600 sm:col-span-2">{script.description}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div>
        <Link id="link-back-home" to="/" className="btn-secondary no-underline">
          Voltar ao início
        </Link>
      </div>
    </section>
  );
}
