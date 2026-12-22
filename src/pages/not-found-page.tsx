import { Link, useLocation } from "react-router";

export function NotFoundPage() {
  const { pathname } = useLocation();

  return (
    <section className="mx-auto flex max-w-xl flex-col items-start gap-5 py-12">
      <p className="m-0 font-mono text-sm font-medium text-amber-700">404</p>
      <h1 className="m-0 text-3xl font-bold tracking-tight text-stone-900">
        Página não encontrada
      </h1>
      <p className="m-0 text-base leading-relaxed text-stone-600">
        Nenhuma rota corresponde ao caminho{" "}
        <code className="rounded bg-stone-200/70 px-1.5 py-0.5 text-sm text-stone-900">
          {pathname}
        </code>
        .
      </p>
      <Link className="btn-primary no-underline" id="link-return-home" to="/">
        Ir para a página inicial
      </Link>
    </section>
  );
}
