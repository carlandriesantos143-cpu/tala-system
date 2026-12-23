import { useEffect, useRef } from "react";
import { NavLink } from "react-router";
import {
  LayoutDashboard,
  FileText,
  Phone,
  Bell,
  Activity,
  BarChart3,
  Settings,
  Users,
  ScrollText,
  ShieldCheck,
  X,
} from "lucide-react";
import { TalaLogo } from "../TalaLogo";
import { useAuth } from "../../context/AuthContext";
import {
  canManageUsers,
  canViewAuditLogs,
  getRoleLabel,
} from "../../utils/permissions";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  superAdminOnly?: boolean;
}

const navItems: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/articles", label: "Articles", icon: FileText },
  { to: "/admin/contacts", label: "Emergency Contacts", icon: Phone },
  { to: "/admin/alerts", label: "Alerts", icon: Bell },
  { to: "/admin/triage", label: "Triage Protocol", icon: Activity },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  {
    to: "/admin/users",
    label: "Staff & Roles",
    icon: Users,
    superAdminOnly: true,
  },
  {
    to: "/admin/audit-logs",
    label: "Audit Logs",
    icon: ScrollText,
    superAdminOnly: true,
  },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

interface SidebarProps {
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

export function Sidebar({ drawerOpen, onCloseDrawer }: SidebarProps) {
  const { role, isDemoMode } = useAuth();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const showSuperAdminItems = canManageUsers(role) && canViewAuditLogs(role);

  const visibleItems = navItems.filter(
    (item) => !item.superAdminOnly || showSuperAdminItems,
  );

  // Dismiss mobile/tablet drawer on Escape and move initial focus to Close
  useEffect(() => {
    if (!drawerOpen) return;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseDrawer();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, onCloseDrawer]);

  const renderSidebarContent = (showCloseButton: boolean) => (
    <>
      <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
        <TalaLogo size="md" subtitle="Offline Health Guide" />
        {showCloseButton && (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close navigation menu"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav
        aria-label="Admin navigation"
        className="flex-1 px-3 py-3 space-y-1 overflow-y-auto"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={showCloseButton ? onCloseDrawer : undefined}
              className={({ isActive }) =>
                `w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 text-sm ${
                  isActive
                    ? "bg-[#F8FAFC] text-[#0F766E] font-semibold border border-[#E2E8F0]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] border border-transparent"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 mx-3 mb-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <ShieldCheck
              className="w-3.5 h-3.5 text-[#0F766E]"
              aria-hidden="true"
            />
            {getRoleLabel(role)}
          </span>
          {isDemoMode && (
            <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] font-mono text-[10px] font-semibold">
              Sandbox
            </span>
          )}
        </div>
        <p className="text-xs text-[#64748B] leading-snug">
          {role === "super_admin"
            ? "Full clinical, staff, and audit access"
            : "Content publishing and read-only triage preview"}
        </p>
      </div>
    </>
  );

  return (
    <>
      {/* Persistent Desktop Left Rail (>= 1024px) */}
      <aside className="hidden lg:flex w-64 bg-white border-r border-[#E2E8F0] flex-col h-full shrink-0">
        {renderSidebarContent(false)}
      </aside>

      {/* Tablet & Mobile Slide-Over Drawer (< 1024px) */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/35"
            aria-hidden="true"
            onClick={onCloseDrawer}
          />
          <aside
            id="admin-sidebar-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            className="relative z-10 w-72 max-w-[82vw] h-full bg-white border-r border-[#E2E8F0] flex flex-col"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
