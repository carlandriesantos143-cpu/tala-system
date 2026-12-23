import { useState, useEffect, useRef } from "react";
import { Outlet, useBlocker, useLocation } from "react-router";
import { FlaskConical, ArrowLeftRight, AlertTriangle } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { AccessibleModal } from "../ui/AccessibleModal";
import { useAuth } from "../../context/AuthContext";
import { getRoleLabel } from "../../utils/permissions";
import { getAdminPageTitle } from "../../utils/routeMeta";

export interface AdminOutletContext {
  setHasUnsavedTriage: (dirty: boolean) => void;
}

export function AdminLayout() {
  const location = useLocation();
  const [hasUnsavedTriage, setHasUnsavedTriage] = useState(false);
  const [pendingRoleSwitch, setPendingRoleSwitch] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mainShellRef = useRef<HTMLDivElement | null>(null);
  const { role, isDemoMode, enterDemoMode } = useAuth();

  const pageTitle = getAdminPageTitle(location.pathname);

  // Block client-side route transitions away from /admin/triage when unsaved edits exist
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedTriage && currentLocation.pathname !== nextLocation.pathname,
  );

  // Auto-close mobile/tablet drawer on route change & clear stale dirty state off /admin/triage
  useEffect(() => {
    setDrawerOpen(false);
    if (!location.pathname.startsWith("/admin/triage")) {
      setHasUnsavedTriage(false);
    }
  }, [location.pathname]);

  // Mark background admin shell inert while slide-over sidebar drawer is open (< lg)
  useEffect(() => {
    const el = mainShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    el.inert = drawerOpen;
    return () => {
      el.inert = false;
    };
  }, [drawerOpen]);

  const handleSwitchDemoRole = () => {
    if (hasUnsavedTriage) {
      setPendingRoleSwitch(true);
      return;
    }
    const nextRole = role === "super_admin" ? "health_staff" : "super_admin";
    enterDemoMode(nextRole);
  };

  const showUnsavedModal = blocker.state === "blocked" || pendingRoleSwitch;

  const handleStayAndEdit = () => {
    setPendingRoleSwitch(false);
    if (blocker.state === "blocked") {
      blocker.reset();
    }
  };

  const handleDiscardAndLeave = () => {
    const wasRoleSwitch = pendingRoleSwitch;
    setPendingRoleSwitch(false);
    setHasUnsavedTriage(false);

    if (blocker.state === "blocked") {
      blocker.proceed();
      return;
    }
    if (wasRoleSwitch) {
      const nextRole = role === "super_admin" ? "health_staff" : "super_admin";
      enterDemoMode(nextRole);
    }
  };

  return (
    <div className="flex h-full overflow-hidden">
      <a href="#admin-main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
      />

      <div
        ref={mainShellRef}
        className="flex-1 flex flex-col min-w-0 overflow-hidden"
      >
        {isDemoMode && (
          <div
            role="status"
            className="bg-[#FFFBEB] border-b border-[#FDE68A] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-center gap-2 text-xs text-[#92400E] min-w-0">
              <FlaskConical
                className="w-4 h-4 text-[#B45309] shrink-0"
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
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#FDE68A] hover:border-[#B45309] text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer shrink-0"
            >
              <ArrowLeftRight
                className="w-3.5 h-3.5 text-[#B45309]"
                aria-hidden="true"
              />
              Switch to {role === "super_admin" ? "Health Staff" : "Super Admin"}
            </button>
          </div>
        )}

        <Header
          title={pageTitle}
          drawerOpen={drawerOpen}
          onOpenDrawer={() => setDrawerOpen(true)}
        />

        <main
          id="admin-main-content"
          tabIndex={-1}
          className="flex-1 overflow-hidden focus:outline-none"
        >
          <Outlet context={{ setHasUnsavedTriage } satisfies AdminOutletContext} />
        </main>
      </div>

      {/* Accessible Unsaved Triage Changes Confirmation Modal */}
      <AccessibleModal
        open={showUnsavedModal}
        onClose={handleStayAndEdit}
        title="Discard unsaved triage changes?"
        description="You have unsaved edits in the Triage Protocol editor. Leaving now will discard those changes."
        titleId="unsaved-triage-dialog-title"
        maxWidthClassName="max-w-md"
        headerLeading={
          <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] shrink-0">
            <AlertTriangle
              className="w-5 h-5 text-[#B45309]"
              aria-hidden="true"
            />
          </div>
        }
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={handleStayAndEdit}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
            >
              Stay & Edit
            </button>
            <button
              type="button"
              onClick={handleDiscardAndLeave}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
            >
              Discard & Leave
            </button>
          </>
        }
      />
    </div>
  );
}
