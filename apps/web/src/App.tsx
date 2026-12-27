import { createBrowserRouter, Navigate, redirect, RouterProvider } from "react-router";
import { Layout } from "./layout/Layout";
import { Onboarding } from "./onboarding/Onboarding";
import { Placeholder } from "./pages/Placeholder";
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

function page(key: PageKey) {
  if (key === "today") return { element: <Today />, loader: todayLoader };
  if (key === "week") return { element: <Week />, loader: todayLoader };
  if (key === "shopping") return { element: <Shopping />, loader: shoppingLoader };
  if (key === "progress") return { element: <Progress />, loader: progressLoader };
  if (key === "saved") return { element: <Saved />, loader: savedLoader };
  if (key === "settings") return { element: <Settings />, loader: settingsLoader };
  return { element: <Placeholder page={key} /> };
}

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
      ...PAGES.filter((p) => p.key !== "onboarding").map((p) => ({ path: p.path, ...page(p.key) })),
      { path: "/saved/:id", element: <SavedRecipe />, loader: savedLoader },
      { path: "*", element: <Navigate to="/today" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
