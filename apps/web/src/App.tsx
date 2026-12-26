import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { Layout } from "./layout/Layout";
import { Onboarding } from "./onboarding/Onboarding";
import { Placeholder } from "./pages/Placeholder";
import { Settings } from "./pages/Settings";
import { PAGES } from "./routes";

const router = createBrowserRouter([
  { path: "/onboarding", element: <Onboarding /> },
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      ...PAGES.filter((p) => p.key !== "onboarding").map((p) => ({
        path: p.path,
        element: p.key === "settings" ? <Settings /> : <Placeholder page={p.key} />,
      })),
      { path: "*", element: <Navigate to="/today" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
