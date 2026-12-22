import { NavLink, Outlet } from "react-router";

import { ThemeToggle } from "components/theme-toggle";

export function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-stone-50/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6">
          <NavLink
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-stone-900 no-underline"
            id="nav-brand"
            to="/"
          >
            <img
              alt=""
              className="h-6 w-6"
              height={24}
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              width={24}
            />
            <span>Anki Package Creator</span>
          </NavLink>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="text-xs text-stone-500">
              Criado por{" "}
              <a
                className="font-medium text-stone-800 underline decoration-stone-300 underline-offset-2 transition-colors hover:text-stone-950"
                href="https://github.com/alvarogfn"
                id="author-link"
                rel="noreferrer"
                target="_blank"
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
    </div>
  );
}
