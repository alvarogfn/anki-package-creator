import { createBrowserRouter } from "react-router";

import { RootLayout } from "layouts/root-layout";
import { AboutPage } from "pages/about-page";
import { HomePage } from "pages/home-page";
import { NotFoundPage } from "pages/not-found-page";

export const router = createBrowserRouter(
  [
    {
      children: [
        {
          Component: HomePage,
          index: true,
        },
        {
          Component: AboutPage,
          path: "sobre",
        },
        {
          Component: NotFoundPage,
          path: "*",
        },
      ],
      Component: RootLayout,
      path: "/",
    },
  ],
  {
    basename: import.meta.env.BASE_URL,
  },
);
