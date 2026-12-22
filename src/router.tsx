import { createBrowserRouter } from "react-router";

import { RootLayout } from "./layouts/RootLayout";
import { AboutPage } from "./pages/AboutPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";

export const router = createBrowserRouter(
  [
    {
      path: "/",
      Component: RootLayout,
      children: [
        {
          index: true,
          Component: HomePage,
        },
        {
          path: "sobre",
          Component: AboutPage,
        },
        {
          path: "*",
          Component: NotFoundPage,
        },
      ],
    },
  ],
  {
    basename: import.meta.env.BASE_URL,
  },
);
