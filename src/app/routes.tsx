import { lazy, Suspense, useEffect, type ReactNode } from "react";
import {
  createBrowserRouter,
  createMemoryRouter,
  Outlet,
  useLocation,
  type RouteObject,
} from "react-router";
import { LandingPage } from "./pages/LandingPage";
import { MobileLayout } from "./components/layout/MobileLayout";
import { NotFoundPage } from "./pages/NotFoundPage";
import { ProtectedRoute } from "./components/shared/ProtectedRoute";
import { RoleGuard } from "./components/shared/RoleGuard";
import { RouteSkeleton } from "./components/shared/RouteSkeleton";
import { OfflineBadge } from "./components/shared/OfflineBadge";
import { getDocumentTitleForPath } from "./utils/routeMeta";

// Strictly lazy-load staff login, AdminLayout, and every Admin page so mobile
// residents never download admin modules or charting libraries (Recharts).
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const AdminLayout = lazy(() =>
  import("./components/layout/AdminLayout").then((m) => ({
    default: m.AdminLayout,
  })),
);
const DashboardPage = lazy(() =>
  import("./pages/admin/DashboardPage").then((m) => ({
    default: m.DashboardPage,
  })),
);
const ArticlesPage = lazy(() =>
  import("./pages/admin/ArticlesPage").then((m) => ({
    default: m.ArticlesPage,
  })),
);
const ContactsPage = lazy(() =>
  import("./pages/admin/ContactsPage").then((m) => ({
    default: m.ContactsPage,
  })),
);
const AlertsPage = lazy(() =>
  import("./pages/admin/AlertsPage").then((m) => ({ default: m.AlertsPage })),
);
const TriagePage = lazy(() =>
  import("./pages/admin/TriagePage").then((m) => ({ default: m.TriagePage })),
);
const AnalyticsPage = lazy(() =>
  import("./pages/admin/AnalyticsPage").then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const UsersPage = lazy(() =>
  import("./pages/admin/UsersPage").then((m) => ({ default: m.UsersPage })),
);
const AuditLogsPage = lazy(() =>
  import("./pages/admin/AuditLogsPage").then((m) => ({
    default: m.AuditLogsPage,
  })),
);
const SettingsPage = lazy(() =>
  import("./pages/admin/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);

function withPanelSuspense(node: ReactNode, label: string) {
  return (
    <Suspense fallback={<RouteSkeleton variant="panel" label={label} />}>
      {node}
    </Suspense>
  );
}

/**
 * Root route shell that updates `document.title` dynamically per route and
 * suppresses the global OfflineBadge on `/app` (where MobileLayout renders
 * the single consolidated resident connectivity strip).
 */
function RootRouteShell() {
  const location = useLocation();
  const isResidentApp = location.pathname.startsWith("/app");

  useEffect(() => {
    document.title = getDocumentTitleForPath(location.pathname);
  }, [location.pathname]);

  return (
    <div className="h-full flex flex-col">
      {!isResidentApp && <OfflineBadge />}
      <div className="flex-1 min-h-0">
        <Outlet />
      </div>
    </div>
  );
}

export const routeDefinitions: RouteObject[] = [
  {
    Component: RootRouteShell,
    children: [
      {
        path: "/",
        Component: LandingPage,
      },
      {
        path: "/login",
        element: (
          <Suspense
            fallback={
              <RouteSkeleton variant="full" label="Loading staff sign-in..." />
            }
          >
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
            <Suspense
              fallback={
                <RouteSkeleton
                  variant="full"
                  label="Loading admin console..."
                />
              }
            >
              <AdminLayout />
            </Suspense>
          </ProtectedRoute>
        ),
        children: [
          {
            index: true,
            element: withPanelSuspense(
              <DashboardPage />,
              "Loading dashboard...",
            ),
          },
          {
            path: "articles",
            element: withPanelSuspense(
              <ArticlesPage />,
              "Loading articles...",
            ),
          },
          {
            path: "contacts",
            element: withPanelSuspense(
              <ContactsPage />,
              "Loading emergency contacts...",
            ),
          },
          {
            path: "alerts",
            element: withPanelSuspense(<AlertsPage />, "Loading alerts..."),
          },
          {
            path: "triage",
            element: withPanelSuspense(
              <TriagePage />,
              "Loading triage protocol...",
            ),
          },
          {
            path: "analytics",
            element: withPanelSuspense(
              <AnalyticsPage />,
              "Loading analytics...",
            ),
          },
          {
            path: "users",
            element: (
              <RoleGuard allowedRoles={["super_admin"]}>
                {withPanelSuspense(
                  <UsersPage />,
                  "Loading staff directory...",
                )}
              </RoleGuard>
            ),
          },
          {
            path: "audit-logs",
            element: (
              <RoleGuard allowedRoles={["super_admin"]}>
                {withPanelSuspense(
                  <AuditLogsPage />,
                  "Loading audit logs...",
                )}
              </RoleGuard>
            ),
          },
          {
            path: "settings",
            element: withPanelSuspense(
              <SettingsPage />,
              "Loading settings...",
            ),
          },
        ],
      },
      {
        path: "*",
        Component: NotFoundPage,
      },
    ],
  },
];

export const router =
  typeof window !== "undefined"
    ? createBrowserRouter(routeDefinitions)
    : createMemoryRouter(routeDefinitions);
