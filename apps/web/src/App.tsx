import {
  createBrowserRouter,
  Navigate,
  redirect,
  type RouteObject,
  RouterProvider,
} from "react-router";
import { Layout } from "./layout/Layout";
import { Onboarding } from "./onboarding/Onboarding";
import { About } from "./pages/About";
import { Calculation } from "./pages/Calculation";
import { Progress, progressLoader } from "./pages/Progress";
import { Saved, savedLoader } from "./pages/Saved";
import { SavedRecipe } from "./pages/SavedRecipe";
import { Settings, settingsLoader } from "./pages/Settings";
import { Shopping, shoppingLoader } from "./pages/Shopping";
import { Today, todayLoader } from "./pages/Today";
import { Week } from "./pages/Week";
import { PAGES, type PageKey } from "./routes";
import { SINGLE_KEY, storage } from "./storage";

/** A readable saved profile marks onboarding as done. */
async function onboarded(): Promise<boolean> {
  return (await storage.get("profile", SINGLE_KEY)) !== undefined;
}

const PAGE_ROUTES: Record<Exclude<PageKey, "onboarding">, RouteObject> = {
  today: { element: <Today />, loader: todayLoader },
  week: { element: <Week />, loader: todayLoader },
  shopping: { element: <Shopping />, loader: shoppingLoader },
  progress: { element: <Progress />, loader: progressLoader },
  saved: { element: <Saved />, loader: savedLoader },
  settings: { element: <Settings />, loader: settingsLoader },
  about: { element: <About /> },
  calculation: { element: <Calculation /> },
};

const router = createBrowserRouter([
  {
    path: "/onboarding",
    element: <Onboarding />,
    loader: async () => ((await onboarded()) ? redirect("/today") : null),
    HydrateFallback: () => null,
  },
  {
    element: <Layout />,
    loader: async () => ((await onboarded()) ? null : redirect("/onboarding")),
    HydrateFallback: () => null,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      ...PAGES.flatMap((p) =>
        p.key === "onboarding" ? [] : [{ path: p.path, ...PAGE_ROUTES[p.key] }],
      ),
      { path: "/saved/:id", element: <SavedRecipe />, loader: savedLoader },
      { path: "*", element: <Navigate to="/today" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
