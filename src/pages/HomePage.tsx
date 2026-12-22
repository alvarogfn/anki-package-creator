import { useState } from "react";
import { Link } from "react-router";

interface SampleCard {
  deck: string;
  front: string;
  back: string;
}

const SAMPLE_CARDS: readonly SampleCard[] = [
  {
    deck: "Fundamentos • SPA",
    front: "Qual pacote concentra as APIs do React Router v8?",
    back: "Tudo é importado diretamente de `react-router` (e `react-router/dom` para APIs específicas de DOM). O pacote `react-router-dom` foi removido.",
  },
  {
    deck: "Estilização • UnoCSS",
    front: "Como o UnoCSS é integrado no entrypoint da aplicação?",
    back: "Com o plugin `unocss/vite` antes de `@vitejs/plugin-react` em `vite.config.ts` e `import \"virtual:uno.css\"` em `src/main.tsx`.",
  },
  {
    deck: "Qualidade • Oxc",
    front: "Quais ferramentas cuidam de lint e formatação neste projeto?",
    back: "Oxlint (`npm run lint`) para análise estática e Oxfmt (`npm run fmt`) para formatação consistente em Rust.",
  },
];

export function HomePage() {
  const [cardIndex, setCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const currentCard = SAMPLE_CARDS[cardIndex] ?? SAMPLE_CARDS[0];

  function handleNextCard() {
    setCardIndex((prev) => (prev + 1) % SAMPLE_CARDS.length);
    setShowAnswer(false);
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-10">
      <div className="flex flex-col gap-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          Base front-end pronta
        </p>
        <h1 className="m-0 text-4xl font-bold leading-tight tracking-tight text-stone-900 sm:text-5xl">
          Crie pacotes de cartões Anki direto no navegador.
        </h1>
        <p className="m-0 max-w-2xl text-base leading-relaxed text-stone-600">
          Projeto React 19 em modo SPA puro, sem dependências de servidor ou SSR. Configurado com
          React Router em modo Data, UnoCSS com <code className="text-stone-800">presetWind4</code>,
          Oxlint e Oxfmt.
        </p>
      </div>

      <article
        aria-label="Pré-visualização de cartão de estudo"
        className="flex flex-col gap-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-4">
          <span className="text-xs font-medium text-stone-500">{currentCard.deck}</span>
          <span className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
            {showAnswer ? "Verso" : "Frente"} • {cardIndex + 1}/{SAMPLE_CARDS.length}
          </span>
        </div>

        <div className="flex min-h-28 items-center">
          <p className="m-0 text-lg leading-relaxed font-medium text-stone-900">
            {showAnswer ? currentCard.back : currentCard.front}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 pt-5">
          <button
            id="btn-flip-card"
            type="button"
            className="btn-primary"
            onClick={() => setShowAnswer((prev) => !prev)}
          >
            {showAnswer ? "Mostrar pergunta" : "Mostrar resposta"}
          </button>

          <button
            id="btn-next-card"
            type="button"
            className="btn-secondary"
            onClick={handleNextCard}
          >
            Próximo cartão
          </button>

          <Link
            id="link-about"
            to="/sobre"
            className="ml-auto text-sm font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 transition-colors hover:text-stone-900"
          >
            Ver arquitetura
          </Link>
        </div>
      </article>
    </section>
  );
}
