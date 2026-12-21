import { useState, useEffect, useMemo } from "react";
import {
  Users,
  ShieldCheck,
  UserCheck,
  UserX,
  ArrowLeftRight,
  Loader2,
  RefreshCw,
  AlertTriangle,
  X,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import {
  canModifyTargetStaff,
  getRoleLabel,
  normalizeUserRole,
  type UserRole,
} from "@/app/utils/permissions";
import { toast } from "sonner";

interface StaffRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  updated_at: string | null;
}

interface PendingAction {
  target: StaffRow;
  nextRole: UserRole;
  nextActive: boolean;
  title: string;
  description: string;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return `${d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })} ${d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })}`;
}

export function UsersPage() {
  const { user, role, isDemoMode } = useAuth();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      if (isDemoMode) {
        setStaff(
          demoSandbox.getStaff().map((s) => ({
            id: s.id,
            full_name: s.full_name,
            email: s.email,
            role: s.role,
            is_active: s.is_active,
            updated_at: s.updated_at,
          })),
        );
        return;
      }

      const { data, error } = await supabase
        .from("bhw_users")
        .select("id, full_name, email, role, is_active, updated_at")
        .order("role", { ascending: false })
        .order("full_name", { ascending: true });

      if (error) throw error;

      const mapped: StaffRow[] = (data ?? []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        full_name: String(row.full_name || row.email || "Unnamed Staff"),
        email: String(row.email || ""),
        role: normalizeUserRole(row.role) ?? "health_staff",
        is_active: row.is_active === true,
        updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
      }));
      setStaff(mapped);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[TALA Users] Load failed:", err);
      toast.error(`Failed to load staff directory: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStaff();
  }, [isDemoMode]);

  const activeSuperAdminCount = useMemo(
    () => staff.filter((s) => s.role === "super_admin" && s.is_active).length,
    [staff],
  );

  const activeCount = useMemo(
    () => staff.filter((s) => s.is_active).length,
    [staff],
  );

  const requestChange = (
    target: StaffRow,
    nextRole: UserRole,
    nextActive: boolean,
  ) => {
    if (!user) return;
    const check = canModifyTargetStaff({
      actorId: user.id,
      actorRole: role,
      actorIsActive: user.is_active,
      targetId: target.id,
      targetCurrentRole: target.role,
      targetCurrentActive: target.is_active,
      nextRole,
      nextActive,
      activeSuperAdminCount,
    });

    if (!check.allowed) {
      toast.error(check.reason || "Action is not permitted.");
      return;
    }

    const isRoleChange = nextRole !== target.role;
    setPendingAction({
      target,
      nextRole,
      nextActive,
      title: isRoleChange
        ? `Change role to ${getRoleLabel(nextRole)}?`
        : nextActive
          ? "Reactivate staff account?"
          : "Deactivate staff account?",
      description: isRoleChange
        ? `${target.full_name} (${target.email}) will immediately have ${getRoleLabel(nextRole)} privileges enforced by Row Level Security.`
        : nextActive
          ? `${target.full_name} (${target.email}) will regain access to the staff portal as ${getRoleLabel(target.role)}.`
          : `${target.full_name} (${target.email}) will be locked out of all admin reads and writes immediately.`,
    });
  };

  const executeChange = async () => {
    if (!pendingAction || !user) return;
    const { target, nextRole, nextActive } = pendingAction;

    setSavingId(target.id);
    try {
      if (isDemoMode) {
        const isRoleChange = nextRole !== target.role;
        const summary = isRoleChange
          ? `Changed role for ${target.email} from ${target.role} to ${nextRole}`
          : `${nextActive ? "Reactivated" : "Deactivated"} staff account ${target.email}`;
        demoSandbox.updateStaff(
          target.id,
          { role: nextRole, is_active: nextActive },
          { id: user.id, email: user.email, role: user.role },
          summary,
          {
            old_role: target.role,
            new_role: nextRole,
            old_is_active: target.is_active,
            new_is_active: nextActive,
          },
        );
        await fetchStaff();
        toast.success("Staff account updated in Demo Sandbox.");
        setPendingAction(null);
        return;
      }

      const { error } = await supabase
        .from("bhw_users")
        .update({ role: nextRole, is_active: nextActive })
        .eq("id", target.id);

      if (error) throw error;

      await fetchStaff();
      toast.success("Staff permissions updated.");
      setPendingAction(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Database policy rejected this update.";
      console.error("[TALA Users] Update failed:", err);
      toast.error(`Failed to update staff account: ${msg}`);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Header & Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div>
          <h3 className="text-lg font-semibold text-[#0F172A]">
            Staff Directory & Role Governance
          </h3>
          <p className="text-sm text-[#475569] mt-0.5">
            Assign Super Admin or Health Staff roles and soft-deactivate accounts.
            Every change is recorded in the immutable Audit Log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchStaff()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Inline Metric Row (hairline divided, no card soup) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-4 flex items-center gap-3">
          <Users className="w-5 h-5 text-[#0F766E] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Total Staff Accounts</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">
              {staff.length}
            </p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Active Super Admins</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">
              {activeSuperAdminCount}
            </p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <UserCheck className="w-5 h-5 text-[#15803D] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Active Staff / Deactivated</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">
              {activeCount}{" "}
              <span className="text-sm font-normal text-[#64748B]">
                / {staff.length - activeCount}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <th className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Staff Member
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Role
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Status
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Last Updated
                </th>
                <th className="px-5 py-3.5 text-xs font-semibold text-[#475569] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
                    <div className="inline-flex items-center gap-2 text-sm text-[#475569]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                      Loading staff directory...
                    </div>
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-[#64748B]"
                  >
                    No staff accounts found.
                  </td>
                </tr>
              ) : (
                staff.map((member) => {
                  const isSelf = member.id === user?.id;
                  const nextRole: UserRole =
                    member.role === "super_admin"
                      ? "health_staff"
                      : "super_admin";

                  const roleGuard = user
                    ? canModifyTargetStaff({
                        actorId: user.id,
                        actorRole: role,
                        actorIsActive: user.is_active,
                        targetId: member.id,
                        targetCurrentRole: member.role,
                        targetCurrentActive: member.is_active,
                        nextRole,
                        nextActive: member.is_active,
                        activeSuperAdminCount,
                      })
                    : { allowed: false, reason: "Unauthorized" };

                  const statusGuard = user
                    ? canModifyTargetStaff({
                        actorId: user.id,
                        actorRole: role,
                        actorIsActive: user.is_active,
                        targetId: member.id,
                        targetCurrentRole: member.role,
                        targetCurrentActive: member.is_active,
                        nextRole: member.role,
                        nextActive: !member.is_active,
                        activeSuperAdminCount,
                      })
                    : { allowed: false, reason: "Unauthorized" };

                  return (
                    <tr
                      key={member.id}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#0F172A]">
                            {member.full_name}
                          </span>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] font-mono text-[#475569]">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-[#64748B] mt-0.5">
                          {member.email}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border ${
                            member.role === "super_admin"
                              ? "bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]"
                              : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]"
                          }`}
                        >
                          {getRoleLabel(member.role)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                            member.is_active
                              ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                              : "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              member.is_active ? "bg-[#15803D]" : "bg-[#DC2626]"
                            }`}
                          />
                          {member.is_active ? "Active" : "Deactivated"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs font-mono text-[#64748B]">
                        {formatDateTime(member.updated_at)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={!roleGuard.allowed || savingId === member.id}
                            title={
                              roleGuard.allowed
                                ? `Switch role to ${getRoleLabel(nextRole)}`
                                : roleGuard.reason
                            }
                            onClick={() =>
                              requestChange(member, nextRole, member.is_active)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5 text-[#0F766E]" />
                            Make {getRoleLabel(nextRole)}
                          </button>

                          <button
                            type="button"
                            disabled={!statusGuard.allowed || savingId === member.id}
                            title={
                              statusGuard.allowed
                                ? member.is_active
                                  ? "Soft-deactivate account"
                                  : "Reactivate account"
                                : statusGuard.reason
                            }
                            onClick={() =>
                              requestChange(member, member.role, !member.is_active)
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              member.is_active
                                ? "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2]"
                                : "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]"
                            }`}
                          >
                            {member.is_active ? (
                              <>
                                <UserX className="w-3.5 h-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                Reactivate
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => setPendingAction(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-staff-action-title"
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] shrink-0">
                  <AlertTriangle className="w-5 h-5 text-[#D97706]" />
                </div>
                <div>
                  <h4
                    id="confirm-staff-action-title"
                    className="text-base font-semibold text-[#0F172A]"
                  >
                    {pendingAction.title}
                  </h4>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                    {pendingAction.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                aria-label="Close confirmation"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingId !== null}
                onClick={() => void executeChange()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
