import { lazy, Suspense, useState, useCallback } from "react";
import { FlaskConical, ArrowLeftRight, AlertTriangle, X } from "lucide-react";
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

type PendingNavIntent =
  | { kind: "page"; target: string }
  | { kind: "switch_role" };

export function AdminLayout() {
  const [activePage, setActivePage] = useState("dashboard");
  const [hasUnsavedTriage, setHasUnsavedTriage] = useState(false);
  const [pendingNav, setPendingNav] = useState<PendingNavIntent | null>(null);
  const { role, isDemoMode, enterDemoMode } = useAuth();

  const requestNavigate = useCallback(
    (targetPage: string) => {
      if (targetPage === activePage) return;
      if (activePage === "triage" && hasUnsavedTriage) {
        setPendingNav({ kind: "page", target: targetPage });
        return;
      }
      setActivePage(targetPage);
    },
    [activePage, hasUnsavedTriage],
  );

  const handleSwitchDemoRole = () => {
    if (activePage === "triage" && hasUnsavedTriage) {
      setPendingNav({ kind: "switch_role" });
      return;
    }
    const nextRole = role === "super_admin" ? "health_staff" : "super_admin";
    enterDemoMode(nextRole);
  };

  const confirmLeaveUnsaved = () => {
    const intent = pendingNav;
    setPendingNav(null);
    setHasUnsavedTriage(false);
    if (!intent) return;
    if (intent.kind === "page") {
      setActivePage(intent.target);
    } else if (intent.kind === "switch_role") {
      const nextRole = role === "super_admin" ? "health_staff" : "super_admin";
      enterDemoMode(nextRole);
    }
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
        return <TriagePage onDirtyChange={setHasUnsavedTriage} />;
      case "analytics":
        return <AnalyticsPage />;
      case "users":
        return (
          <RoleGuard
            allowedRoles={["super_admin"]}
            onReturnToDashboard={() => requestNavigate("dashboard")}
          >
            <UsersPage />
          </RoleGuard>
        );
      case "audit-logs":
        return (
          <RoleGuard
            allowedRoles={["super_admin"]}
            onReturnToDashboard={() => requestNavigate("dashboard")}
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
      <Sidebar active={activePage} onNavigate={requestNavigate} />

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
              <ArrowLeftRight
                className="w-3.5 h-3.5 text-[#D97706]"
                aria-hidden="true"
              />
              Switch to {role === "super_admin" ? "Health Staff" : "Super Admin"}
            </button>
          </div>
        )}

        <Header
          title={pageTitles[activePage] || "TALA Admin"}
          onNavigate={requestNavigate}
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

      {/* Unsaved Triage Changes Confirmation Modal */}
      {pendingNav && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setPendingNav(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-triage-dialog-title"
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#D97706]" />
                </div>
                <div>
                  <h4
                    id="unsaved-triage-dialog-title"
                    className="text-base font-semibold text-[#0F172A]"
                  >
                    Discard unsaved triage changes?
                  </h4>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                    You have unsaved edits in the Triage Protocol editor. Leaving
                    now will discard those changes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingNav(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setPendingNav(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
              >
                Stay & Edit
              </button>
              <button
                type="button"
                onClick={confirmLeaveUnsaved}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
              >
                Discard & Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
