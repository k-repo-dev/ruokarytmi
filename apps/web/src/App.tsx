import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { Layout } from "./layout/Layout";
import { Placeholder } from "./pages/Placeholder";
import { Settings } from "./pages/Settings";
import { PAGES } from "./routes";

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      ...PAGES.map((p) => ({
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
