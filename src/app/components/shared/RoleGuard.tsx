import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { getRoleLabel, type UserRole } from "../../utils/permissions";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: ReactNode;
  onReturnToDashboard?: () => void;
}

export interface RoleGuardAccessCheck {
  isAuthenticated: boolean;
  isActive: boolean;
  role: UserRole | null;
  allowedRoles: readonly UserRole[];
}

/**
 * Pure RBAC helper backing `<RoleGuard />` and unit tests.
 */
export function hasRoleGuardAccess({
  isAuthenticated,
  isActive,
  role,
  allowedRoles,
}: RoleGuardAccessCheck): boolean {
  return Boolean(isAuthenticated && isActive && role && allowedRoles.includes(role));
}

/**
 * Frontend RBAC route/view guard paired with Supabase PostgreSQL RLS.
 * Renders a calm clinical restriction panel if the active staff role lacks access.
 */
export function RoleGuard({
  allowedRoles,
  children,
  onReturnToDashboard,
}: RoleGuardProps) {
  const navigate = useNavigate();
  const { user, role, isAuthenticated } = useAuth();

  if (
    hasRoleGuardAccess({
      isAuthenticated,
      isActive: Boolean(user?.is_active),
      role,
      allowedRoles,
    })
  ) {
    return <>{children}</>;
  }

  const handleReturn = () => {
    if (onReturnToDashboard) {
      onReturnToDashboard();
    } else {
      navigate("/admin");
    }
  };

  return (
    <div className="h-full w-full flex items-center justify-center bg-[#F8FAFC] p-6 sm:p-8">
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#DC2626]" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Access Restricted · Super Admin Required
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Your current role ({getRoleLabel(role)}) does not have permission
              to view or modify this module. Access is also enforced at the
              database level via Row Level Security.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0] flex justify-end">
          <button
            type="button"
            onClick={handleReturn}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-medium transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
