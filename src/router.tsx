import { createBrowserRouter } from "react-router";

import { RootLayout } from "layouts/root-layout";
import { AboutPage } from "pages/about-page";
import { HomePage } from "pages/home-page";
import { NotFoundPage } from "pages/not-found-page";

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
