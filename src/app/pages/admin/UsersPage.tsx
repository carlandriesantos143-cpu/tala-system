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
  Plus,
  Edit2,
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { addDemoStaff, demoSandbox } from "@/app/services/demoSandbox";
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

interface EdgeInvokeResult {
  ok: boolean;
  data?: Record<string, unknown>;
  errorMessage?: string;
  isUnavailable?: boolean;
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

function generateTempPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < length; i++) {
    chars.push(all[bytes[i] % all.length]);
  }
  return chars.join("");
}

const DEFAULT_STAFF_ERROR =
  "Unable to save changes right now. Please try again.";

/**
 * Normalizes Edge Function JSON errors, Supabase PostgREST errors, and raw
 * PostgreSQL constraint strings into calm, plain-language clinical messages.
 * Never surfaces raw table names, constraint IDs, or SQLSTATE details to staff.
 */
export function toFriendlyStaffError(
  err: unknown,
  fallback = DEFAULT_STAFF_ERROR,
): string {
  let raw = "";
  let code = "";

  if (typeof err === "string") {
    raw = err.trim();
  } else if (err instanceof Error) {
    raw = err.message.trim();
  } else if (err && typeof err === "object") {
    const record = err as Record<string, unknown>;
    if (typeof record.code === "string") code = record.code.trim();
    if (typeof record.error === "string") raw = record.error.trim();
    else if (typeof record.message === "string") raw = record.message.trim();
  }

  // Unwrap JSON-encoded `{ "error": "..." }` strings if returned directly
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) {
        raw = parsed.error.trim();
      } else if (typeof parsed.message === "string" && parsed.message.trim()) {
        raw = parsed.message.trim();
      }
    } catch {
      // Keep original string for pattern checks below
    }
  }

  if (!raw && !code) return fallback;

  const lower = raw.toLowerCase();

  // Duplicate / unique constraint errors (Postgres 23505 or Auth duplicate email)
  if (
    code === "23505" ||
    lower.includes("23505") ||
    lower.includes("duplicate key") ||
    lower.includes("unique constraint") ||
    lower.includes("already been registered") ||
    lower.includes("email_exists") ||
    lower.includes("user_already_exists")
  ) {
    return "A staff account with this email already exists.";
  }

  // Edge Function / network transport failures
  if (
    lower.includes("failed to send a request to the edge function") ||
    lower.includes("functionsfetcherror") ||
    lower.includes("functionsrelayerror") ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed")
  ) {
    return "Staff management service is currently unavailable. Please check your connection or verify the Edge Function is deployed.";
  }

  // Generic non-2xx Edge Function wrapper without parsed JSON detail
  if (lower.includes("edge function returned a non-2xx")) {
    return fallback;
  }

  // Preserve clear domain guard messages from Postgres triggers / Edge Function
  if (
    lower.includes("last active super admin") ||
    lower.includes("cannot demote or deactivate their own") ||
    lower.includes("cannot demote or deactivate your own") ||
    lower.includes("cannot deactivate or modify their own") ||
    lower.includes("staff email addresses cannot be modified")
  ) {
    return raw;
  }

  // Permission / RLS rejections
  if (
    code === "42501" ||
    lower.includes("row-level security") ||
    lower.includes("permission denied")
  ) {
    return "You do not have permission to perform this action.";
  }

  // Catch any other leaked SQL / constraint / internal database identifiers
  if (
    lower.includes("violates") ||
    lower.includes("constraint") ||
    lower.includes("pkey") ||
    lower.includes("fkey") ||
    lower.includes("bhw_users") ||
    lower.includes("auth.users") ||
    lower.includes("sqlstate") ||
    lower.includes("pgrst") ||
    lower.includes("relation \"") ||
    lower.includes("column \"") ||
    lower.includes("null value in column") ||
    lower.includes("syntax error")
  ) {
    return fallback;
  }

  return raw || fallback;
}

async function invokeStaffEdgeFunction(
  body: Record<string, unknown>,
): Promise<EdgeInvokeResult> {
  try {
    const { data, error } = await supabase.functions.invoke(
      "admin-staff-manage",
      { body },
    );

    if (!error) {
      if (data && typeof data === "object" && "error" in data && data.error) {
        return {
          ok: false,
          errorMessage: toFriendlyStaffError(data),
          isUnavailable: false,
        };
      }
      return {
        ok: true,
        data: (data as Record<string, unknown>) ?? {},
      };
    }

    const errName = error.name || "";
    const ctx = (error as { context?: Response }).context;

    if (errName === "FunctionsFetchError" || errName === "FunctionsRelayError") {
      return {
        ok: false,
        errorMessage: toFriendlyStaffError(error),
        isUnavailable: true,
      };
    }

    if (ctx && typeof ctx.status === "number") {
      if (ctx.status === 404) {
        return {
          ok: false,
          errorMessage:
            "Staff management service is not deployed yet. Please deploy the staff management Edge Function.",
          isUnavailable: true,
        };
      }
      try {
        const parsed = (await ctx.clone().json()) as { error?: string };
        if (parsed?.error) {
          return {
            ok: false,
            errorMessage: toFriendlyStaffError(parsed),
            isUnavailable: false,
          };
        }
      } catch {
        // Ignore JSON parse error on non-JSON response
      }
    }

    return {
      ok: false,
      errorMessage: toFriendlyStaffError(error),
      isUnavailable: false,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      errorMessage: toFriendlyStaffError(
        err,
        "Unable to reach staff management service. Please try again.",
      ),
      isUnavailable: true,
    };
  }
}

export function UsersPage() {
  const { user, role, isDemoMode } = useAuth();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  // Add Staff Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "health_staff" as UserRole,
  });
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Edit Name Modal state
  const [editingMember, setEditingMember] = useState<StaffRow | null>(null);
  const [editNameValue, setEditNameValue] = useState("");
  const [editNameError, setEditNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  // Reset Password Modal state
  const [resetTarget, setResetTarget] = useState<StaffRow | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resettingPassword, setResettingPassword] = useState(false);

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
      const msg = toFriendlyStaffError(
        err,
        "Unable to load the staff directory right now. Please try again.",
      );
      console.error("[TALA Users] Load failed:", err);
      toast.error(msg);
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

  // ── Add Staff ─────────────────────────────────────────────────────────────
  const openAddModal = () => {
    setAddForm({
      full_name: "",
      email: "",
      password: "",
      role: "health_staff",
    });
    setShowAddPassword(false);
    setAddError(null);
    setShowAddModal(true);
  };

  const handleCreateStaff = async () => {
    if (!user) return;
    const fullName = addForm.full_name.trim();
    const email = addForm.email.trim().toLowerCase();
    const password = addForm.password;

    if (!fullName) {
      setAddError("Full name is required.");
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAddError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setAddError("Temporary password must be at least 8 characters.");
      return;
    }

    setAddError(null);
    setCreatingStaff(true);

    try {
      if (isDemoMode) {
        addDemoStaff(
          { full_name: fullName, email, role: addForm.role },
          { id: user.id, email: user.email, role: user.role },
        );
        await fetchStaff();
        setShowAddModal(false);
        toast.success(`Added ${fullName} in Demo Sandbox.`);
        return;
      }

      const result = await invokeStaffEdgeFunction({
        action: "create",
        full_name: fullName,
        email,
        password,
        role: addForm.role,
      });

      if (!result.ok) {
        const message = toFriendlyStaffError(
          result.errorMessage,
          "Unable to create staff account right now. Please try again.",
        );
        setAddError(message);
        toast.error(message);
        return;
      }

      await fetchStaff();
      setShowAddModal(false);
      toast.success(`Staff account created for ${fullName}.`);
    } catch (err: unknown) {
      const msg = toFriendlyStaffError(
        err,
        "Unable to create staff account right now. Please try again.",
      );
      setAddError(msg);
      toast.error(msg);
    } finally {
      setCreatingStaff(false);
    }
  };

  // ── Edit Staff Name ───────────────────────────────────────────────────────
  const openEditNameModal = (member: StaffRow) => {
    setEditingMember(member);
    setEditNameValue(member.full_name);
    setEditNameError(null);
  };

  const handleSaveName = async () => {
    if (!editingMember || !user) return;
    const trimmed = editNameValue.trim();
    if (!trimmed) {
      setEditNameError("Display name cannot be empty.");
      return;
    }
    if (trimmed === editingMember.full_name) {
      setEditingMember(null);
      return;
    }

    setEditNameError(null);
    setSavingName(true);
    try {
      if (isDemoMode) {
        demoSandbox.updateStaff(
          editingMember.id,
          { full_name: trimmed },
          { id: user.id, email: user.email, role: user.role },
          `Updated display name for ${editingMember.email} to "${trimmed}"`,
          { email: editingMember.email, full_name: trimmed },
        );
        await fetchStaff();
        if (editingMember.id === user.id) {
          window.dispatchEvent(new Event("profileUpdated"));
        }
        setEditingMember(null);
        toast.success("Staff name updated in Demo Sandbox.");
        return;
      }

      const { data, error } = await supabase
        .from("bhw_users")
        .update({ full_name: trimmed })
        .eq("id", editingMember.id)
        .select("id");

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          "Update was rejected by database permissions or the account no longer exists.",
        );
      }

      await fetchStaff();
      if (editingMember.id === user.id) {
        window.dispatchEvent(new Event("profileUpdated"));
      }
      setEditingMember(null);
      toast.success("Staff display name updated.");
    } catch (err: unknown) {
      const msg = toFriendlyStaffError(
        err,
        "Unable to update display name right now. Please try again.",
      );
      setEditNameError(msg);
      toast.error(msg);
    } finally {
      setSavingName(false);
    }
  };

  // ── Reset Password ────────────────────────────────────────────────────────
  const openResetPasswordModal = (member: StaffRow) => {
    setResetTarget(member);
    setResetPasswordValue("");
    setShowResetPassword(false);
    setResetError(null);
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !user) return;
    if (resetPasswordValue.length < 8) {
      setResetError("New password must be at least 8 characters.");
      return;
    }

    setResetError(null);
    setResettingPassword(true);
    try {
      if (isDemoMode) {
        demoSandbox.resetStaffPassword(resetTarget.id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchStaff();
        setResetTarget(null);
        toast.success(
          `Password reset simulated for ${resetTarget.full_name} in Demo Sandbox.`,
        );
        return;
      }

      const result = await invokeStaffEdgeFunction({
        action: "reset_password",
        userId: resetTarget.id,
        newPassword: resetPasswordValue,
      });

      if (!result.ok) {
        const message = toFriendlyStaffError(
          result.errorMessage,
          "Unable to reset staff password right now. Please try again.",
        );
        setResetError(message);
        toast.error(message);
        return;
      }

      setResetTarget(null);
      toast.success(`Temporary password updated for ${resetTarget.full_name}.`);
    } catch (err: unknown) {
      const msg = toFriendlyStaffError(
        err,
        "Unable to reset staff password right now. Please try again.",
      );
      setResetError(msg);
      toast.error(msg);
    } finally {
      setResettingPassword(false);
    }
  };

  // ── Role Change & Deactivate / Reactivate ─────────────────────────────────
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
          : `${target.full_name} (${target.email}) will be locked out of all admin reads and writes and have active sessions revoked.`,
    });
  };

  const executeChange = async () => {
    if (!pendingAction || !user) return;
    const { target, nextRole, nextActive } = pendingAction;
    const isRoleChange = nextRole !== target.role;
    const isStatusChange = nextActive !== target.is_active;

    setSavingId(target.id);
    try {
      if (isDemoMode) {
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

      // Route deactivation/reactivation through Edge Function so GoTrue Auth ban
      // and session revocation stay synchronized with bhw_users.is_active.
      if (isStatusChange && !isRoleChange) {
        const edgeRes = await invokeStaffEdgeFunction({
          action: "set_active",
          userId: target.id,
          isActive: nextActive,
        });

        if (edgeRes.ok) {
          await fetchStaff();
          toast.success(
            nextActive
              ? `${target.full_name} reactivated.`
              : `${target.full_name} deactivated and sessions revoked.`,
          );
          setPendingAction(null);
          return;
        }

        if (!edgeRes.isUnavailable) {
          throw new Error(
            edgeRes.errorMessage || "Failed to update staff active status.",
          );
        }

        // Safe fallback when Edge Function is not yet deployed: update DB RLS row
        // and clearly warn that Auth-layer ban requires deploying admin-staff-manage.
        const { data: fallbackRows, error: fallbackError } = await supabase
          .from("bhw_users")
          .update({ is_active: nextActive })
          .eq("id", target.id)
          .select("id");

        if (fallbackError) throw fallbackError;
        if (!fallbackRows || fallbackRows.length === 0) {
          throw new Error(
            "Update was rejected by database permissions or the account no longer exists.",
          );
        }

        await fetchStaff();
        toast.warning(
          `Database status updated for ${target.full_name}, but Auth-layer session revocation requires deploying the 'admin-staff-manage' Edge Function.`,
        );
        setPendingAction(null);
        return;
      }

      const { data, error } = await supabase
        .from("bhw_users")
        .update({ role: nextRole, is_active: nextActive })
        .eq("id", target.id)
        .select("id");

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          "Update was rejected by database permissions or the account no longer exists.",
        );
      }

      await fetchStaff();
      toast.success("Staff permissions updated.");
      setPendingAction(null);
    } catch (err: unknown) {
      const msg = toFriendlyStaffError(
        err,
        "Unable to update staff account right now. Please try again.",
      );
      console.error("[TALA Users] Update failed:", err);
      toast.error(msg);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div>
          <h3 className="text-lg font-semibold text-[#0F172A]">
            Staff Directory & Role Governance
          </h3>
          <p className="text-sm text-[#475569] mt-0.5">
            Create accounts, assign Super Admin or Health Staff roles, reset passwords,
            and soft-deactivate access. Every change is recorded in the immutable Audit Log.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchStaff()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Staff
          </button>
        </div>
      </div>

      {/* Inline Metric Row */}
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
                      className="hover:bg-[#F8FAFC] transition-colors duration-150"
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
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openEditNameModal(member)}
                            title="Edit display name"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-[#0F766E]" />
                            Edit Name
                          </button>

                          <button
                            type="button"
                            onClick={() => openResetPasswordModal(member)}
                            title="Set temporary password"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#D97706]" />
                            Reset Password
                          </button>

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
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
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

      {/* Add Staff Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => !creatingStaff && setShowAddModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-staff-modal-title"
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h4
                  id="add-staff-modal-title"
                  className="text-base font-semibold text-[#0F172A]"
                >
                  Add Staff Account
                </h4>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Create a new Health Staff or Super Admin account.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingStaff}
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="add-staff-name"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="add-staff-name"
                  type="text"
                  value={addForm.full_name}
                  onChange={(e) =>
                    setAddForm({ ...addForm, full_name: e.target.value })
                  }
                  placeholder="e.g. Nurse Clara Mendoza"
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <label
                  htmlFor="add-staff-email"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="add-staff-email"
                  type="email"
                  value={addForm.email}
                  onChange={(e) =>
                    setAddForm({ ...addForm, email: e.target.value })
                  }
                  placeholder="staff@tala-health.org"
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="add-staff-password"
                    className="block text-xs font-medium text-[#475569]"
                  >
                    Temporary Password (min. 8 characters)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddForm({ ...addForm, password: generateTempPassword() });
                      setShowAddPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="add-staff-password"
                    type={showAddPassword ? "text" : "password"}
                    value={addForm.password}
                    onChange={(e) =>
                      setAddForm({ ...addForm, password: e.target.value })
                    }
                    placeholder="Enter or generate password"
                    className="w-full px-3.5 py-2.5 pr-10 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPassword((v) => !v)}
                    aria-label={showAddPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    {showAddPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-staff-role"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Role
                </label>
                <select
                  id="add-staff-role"
                  value={addForm.role}
                  onChange={(e) =>
                    setAddForm({ ...addForm, role: e.target.value as UserRole })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] cursor-pointer"
                >
                  <option value="health_staff">Health Staff</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>

              {addError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] leading-relaxed">
                  {addError}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={creatingStaff}
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingStaff}
                onClick={() => void handleCreateStaff()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {creatingStaff ? "Creating..." : "Create Staff Account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Name Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => !savingName && setEditingMember(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-staff-name-title"
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h4
                  id="edit-staff-name-title"
                  className="text-base font-semibold text-[#0F172A]"
                >
                  Edit Display Name
                </h4>
                <p className="text-xs font-mono text-[#64748B] mt-0.5">
                  {editingMember.email}
                </p>
              </div>
              <button
                type="button"
                disabled={savingName}
                onClick={() => setEditingMember(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="edit-staff-name-input"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="edit-staff-name-input"
                  type="text"
                  value={editNameValue}
                  onChange={(e) => setEditNameValue(e.target.value)}
                  placeholder="Enter staff display name"
                  className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                />
              </div>

              {editNameError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626]">
                  {editNameError}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={savingName}
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingName}
                onClick={() => void handleSaveName()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingName && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Name
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => !resettingPassword && setResetTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-staff-password-title"
            className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h4
                  id="reset-staff-password-title"
                  className="text-base font-semibold text-[#0F172A]"
                >
                  Reset Staff Password
                </h4>
                <p className="text-xs text-[#475569] mt-0.5">
                  Set a new temporary password for{" "}
                  <strong className="font-semibold text-[#0F172A]">
                    {resetTarget.full_name}
                  </strong>{" "}
                  (<span className="font-mono">{resetTarget.email}</span>).
                </p>
              </div>
              <button
                type="button"
                disabled={resettingPassword}
                onClick={() => setResetTarget(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="reset-staff-pw-input"
                    className="block text-xs font-medium text-[#475569]"
                  >
                    New Temporary Password (min. 8 characters)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPasswordValue(generateTempPassword());
                      setShowResetPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="reset-staff-pw-input"
                    type={showResetPassword ? "text" : "password"}
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    placeholder="Enter or generate password"
                    className="w-full px-3.5 py-2.5 pr-10 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((v) => !v)}
                    aria-label={
                      showResetPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    {showResetPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {resetError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] leading-relaxed">
                  {resetError}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={resettingPassword}
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resettingPassword}
                onClick={() => void handleResetPassword()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {resettingPassword && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {resettingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role / Status Confirmation Dialog */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
          onClick={() => savingId === null && setPendingAction(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-staff-action-title"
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
                disabled={savingId !== null}
                onClick={() => setPendingAction(null)}
                aria-label="Close confirmation"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={savingId !== null}
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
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
