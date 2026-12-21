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
} from "lucide-react";
import icon from "@/assets/icons/Star-green.svg";
import { useAuth } from "../../context/AuthContext";
import {
  canManageUsers,
  canViewAuditLogs,
  getRoleLabel,
} from "../../utils/permissions";

interface NavItem {
  id: string;
  label: string;
  icon: typeof LayoutDashboard;
  superAdminOnly?: boolean;
}

const navItems: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "articles", label: "Articles", icon: FileText },
  { id: "contacts", label: "Emergency Contacts", icon: Phone },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "triage", label: "Triage Protocol", icon: Activity },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "users", label: "Staff & Roles", icon: Users, superAdminOnly: true },
  {
    id: "audit-logs",
    label: "Audit Logs",
    icon: ScrollText,
    superAdminOnly: true,
  },
  { id: "settings", label: "Settings", icon: Settings },
];

interface SidebarProps {
  active: string;
  onNavigate: (id: string) => void;
}

export function Sidebar({ active, onNavigate }: SidebarProps) {
  const { role, isDemoMode } = useAuth();
  const showSuperAdminItems = canManageUsers(role) && canViewAuditLogs(role);

  const visibleItems = navItems.filter(
    (item) => !item.superAdminOnly || showSuperAdminItems,
  );

  return (
    <aside className="w-64 bg-white border-r border-[#E2E8F0] flex flex-col h-full shrink-0">
      <div className="p-6 flex items-center gap-3 border-b border-[#E2E8F0]">
        <div className="w-10 h-10 overflow-hidden shrink-0">
          <img src={icon} alt="TALA logo" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[#0F766E] font-bold text-lg leading-tight">
            TALA
          </h1>
          <p className="text-[#64748B] text-[11px] truncate">
            Offline Health Guide
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer text-sm ${
                isActive
                  ? "bg-[#F8FAFC] text-[#0F766E] font-semibold border border-[#E2E8F0]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] border border-transparent"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 mx-3 mb-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            {getRoleLabel(role)}
          </span>
          {isDemoMode && (
            <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] font-mono text-[10px]">
              Sandbox
            </span>
          )}
        </div>
        <p className="text-[11px] text-[#64748B] leading-snug">
          {role === "super_admin"
            ? "Full clinical, staff, and audit access"
            : "Content publishing and read-only triage preview"}
        </p>
      </div>
    </aside>
  );
}
