import { NavLink, Outlet } from "react-router";

export function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6">
          <NavLink
            id="nav-brand"
            to="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-stone-900 no-underline"
          >
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6"
            />
            <span>Anki Package Creator</span>
          </NavLink>

          <div className="flex items-center gap-3">
            <span className="text-xs text-stone-500">
              Criado por{" "}
              <a
                id="author-link"
                href="https://github.com/alvarogfn"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-stone-800 underline decoration-stone-300 underline-offset-2 transition-colors hover:text-stone-950"
              >
                @alvarogfn
              </a>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 bg-stone-50">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-stone-500 sm:px-6">
          <span>SPA front-end only — React 19, React Router, UnoCSS, Oxlint e Oxfmt.</span>
          <span className="font-mono text-stone-400">anki-package-creator</span>
        </div>
      </footer>
    </div>
  );
}
