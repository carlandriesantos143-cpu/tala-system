import { lazy, Suspense, useState } from "react";
import { FlaskConical, ArrowLeftRight } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { RouteSkeleton } from "../shared/RouteSkeleton";
import { RoleGuard } from "../shared/RoleGuard";
import { useAuth } from "../../context/AuthContext";
import { getRoleLabel } from "../../utils/permissions";

// Strictly code-split every admin page so heavy dependencies (e.g., Recharts)
// and Super Admin modules only load on demand.
const DashboardPage = lazy(() =>
  import("../../pages/admin/DashboardPage").then((m) => ({
    default: m.DashboardPage,
  })),
);
const ArticlesPage = lazy(() =>
  import("../../pages/admin/ArticlesPage").then((m) => ({
    default: m.ArticlesPage,
  })),
);
const ContactsPage = lazy(() =>
  import("../../pages/admin/ContactsPage").then((m) => ({
    default: m.ContactsPage,
  })),
);
const AlertsPage = lazy(() =>
  import("../../pages/admin/AlertsPage").then((m) => ({
    default: m.AlertsPage,
  })),
);
const TriagePage = lazy(() =>
  import("../../pages/admin/TriagePage").then((m) => ({
    default: m.TriagePage,
  })),
);
const AnalyticsPage = lazy(() =>
  import("../../pages/admin/AnalyticsPage").then((m) => ({
    default: m.AnalyticsPage,
  })),
);
const SettingsPage = lazy(() =>
  import("../../pages/admin/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);
const UsersPage = lazy(() =>
  import("../../pages/admin/UsersPage").then((m) => ({
    default: m.UsersPage,
  })),
);
const AuditLogsPage = lazy(() =>
  import("../../pages/admin/AuditLogsPage").then((m) => ({
    default: m.AuditLogsPage,
  })),
);

const pageTitles: Record<string, string> = {
  dashboard: "Dashboard",
  articles: "Articles Management",
  contacts: "Emergency Contacts",
  alerts: "Alerts",
  triage: "Triage Protocol",
  analytics: "Analytics",
  users: "Staff & Roles",
  "audit-logs": "Audit Logs",
  settings: "Settings",
};

export function AdminLayout() {
  const [activePage, setActivePage] = useState("dashboard");
  const { role, isDemoMode, enterDemoMode } = useAuth();

  const handleSwitchDemoRole = () => {
    const nextRole = role === "super_admin" ? "health_staff" : "super_admin";
    enterDemoMode(nextRole);
  };

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return <DashboardPage />;
      case "articles":
        return <ArticlesPage />;
      case "contacts":
        return <ContactsPage />;
      case "alerts":
        return <AlertsPage />;
      case "triage":
        return <TriagePage />;
      case "analytics":
        return <AnalyticsPage />;
      case "users":
        return (
          <RoleGuard
            allowedRoles={["super_admin"]}
            onReturnToDashboard={() => setActivePage("dashboard")}
          >
            <UsersPage />
          </RoleGuard>
        );
      case "audit-logs":
        return (
          <RoleGuard
            allowedRoles={["super_admin"]}
            onReturnToDashboard={() => setActivePage("dashboard")}
          >
            <AuditLogsPage />
          </RoleGuard>
        );
      case "settings":
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar active={activePage} onNavigate={setActivePage} />

      <div className="flex-1 flex flex-col overflow-hidden">
        {isDemoMode && (
          <div
            role="status"
            className="bg-[#FFFBEB] border-b border-[#FDE68A] px-6 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs text-[#92400E]">
              <FlaskConical
                className="w-4 h-4 text-[#D97706] shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold text-[#0F172A]">
                  Demo Sandbox Mode
                </strong>{" "}
                · Signed in as{" "}
                <strong className="font-semibold text-[#0F172A]">
                  {getRoleLabel(role)}
                </strong>
                . Changes stay local and reset on reload.
              </span>
            </div>
            <button
              type="button"
              onClick={handleSwitchDemoRole}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white border border-[#FDE68A] hover:border-[#D97706] text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
              Switch to {role === "super_admin" ? "Health Staff" : "Super Admin"}
            </button>
          </div>
        )}

        <Header
          title={pageTitles[activePage] || "TALA Admin"}
          onNavigate={setActivePage}
        />

        <main className="flex-1 overflow-hidden">
          <Suspense
            fallback={
              <RouteSkeleton
                variant="panel"
                label={`Loading ${pageTitles[activePage] || "module"}...`}
              />
            }
          >
            {renderPage()}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
