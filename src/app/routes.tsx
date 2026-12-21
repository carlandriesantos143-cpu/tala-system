import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router";
import { LandingPage } from "./pages/LandingPage";
import { MobileLayout } from "./components/layout/MobileLayout";
import { ProtectedRoute } from "./components/shared/ProtectedRoute";
import { RouteSkeleton } from "./components/shared/RouteSkeleton";

// Lazy-load staff login and admin dashboard so mobile residents never download
// admin modules or charting libraries (Recharts) on initial load.
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const AdminLayout = lazy(() =>
  import("./components/layout/AdminLayout").then((m) => ({
    default: m.AdminLayout,
  })),
);

export const router = createBrowserRouter([
  {
    path: "/",
    Component: LandingPage,
  },
  {
    path: "/login",
    element: (
      <Suspense fallback={<RouteSkeleton variant="full" label="Loading staff sign-in..." />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    path: "/app",
    Component: MobileLayout,
  },
  {
    path: "/admin",
    element: (
      <ProtectedRoute>
        <Suspense fallback={<RouteSkeleton variant="full" label="Loading admin console..." />}>
          <AdminLayout />
        </Suspense>
      </ProtectedRoute>
    ),
  },
]);
