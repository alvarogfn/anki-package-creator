import { NavLink, Outlet } from "react-router";

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-stone-900 text-stone-50"
      : "text-stone-600 hover:bg-stone-200/70 hover:text-stone-900",
  ].join(" ");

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

          <nav aria-label="Navegação principal" className="flex items-center gap-1.5">
            <NavLink id="nav-home" to="/" end className={navLinkClass}>
              Editor
            </NavLink>
            <NavLink id="nav-about" to="/sobre" className={navLinkClass}>
              Arquitetura
            </NavLink>
          </nav>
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
