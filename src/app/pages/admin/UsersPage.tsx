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
  Plus,
  Edit2,
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
  Search,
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
import {
  EMAIL_MAX_LENGTH,
  FIELD_LIMITS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SEARCH_MAX_LENGTH,
  focusFirstInvalidField,
  generateTempPassword,
  validateProfileNameForm,
  validateResetPasswordForm,
  validateStaffCreateForm,
  type FieldErrors,
  type StaffCreateField,
} from "@/app/utils/adminValidation";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import { toast } from "sonner";

const ADD_STAFF_FIELD_IDS: Record<StaffCreateField, string> = {
  full_name: "add-staff-name",
  email: "add-staff-email",
  password: "add-staff-password",
  role: "add-staff-role",
};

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
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState<"All" | UserRole>("All");
  const [filterStatus, setFilterStatus] = useState<"All" | "Active" | "Deactivated">("All");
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
  const [addFieldErrors, setAddFieldErrors] = useState<
    FieldErrors<StaffCreateField>
  >({});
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

  const fetchStaff = async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    if (isBg) setRefreshing(true);
    else setLoading(true);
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
      if (isBg) setRefreshing(false);
      else setLoading(false);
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

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((member) => {
      if (filterRole !== "All" && member.role !== filterRole) return false;
      if (filterStatus === "Active" && !member.is_active) return false;
      if (filterStatus === "Deactivated" && member.is_active) return false;
      if (!q) return true;
      return (
        member.full_name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q)
      );
    });
  }, [staff, search, filterRole, filterStatus]);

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
    setAddFieldErrors({});
    setShowAddModal(true);
  };

  const handleCreateStaff = async () => {
    if (!user) return;

    const validation = validateStaffCreateForm(addForm);
    if (!validation.ok) {
      setAddFieldErrors(validation.errors);
      setAddError(null);
      focusFirstInvalidField(ADD_STAFF_FIELD_IDS, validation.firstErrorField);
      return;
    }

    const { full_name: fullName, email, password, role: staffRole } =
      validation.value;

    setAddFieldErrors({});
    setAddError(null);
    setCreatingStaff(true);

    try {
      if (isDemoMode) {
        addDemoStaff(
          { full_name: fullName, email, role: staffRole },
          { id: user.id, email: user.email, role: user.role },
        );
        await fetchStaff({ background: true });
        setShowAddModal(false);
        toast.success(`Added ${fullName} in Demo Sandbox.`);
        return;
      }

      const result = await invokeStaffEdgeFunction({
        action: "create",
        full_name: fullName,
        email,
        password,
        role: staffRole,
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

      await fetchStaff({ background: true });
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
    const validation = validateProfileNameForm({ full_name: editNameValue });
    if (!validation.ok) {
      setEditNameError(validation.errors.full_name ?? "Invalid display name.");
      focusFirstInvalidField({ full_name: "edit-staff-name-input" }, "full_name");
      return;
    }
    const trimmed = validation.value.full_name;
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
        await fetchStaff({ background: true });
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

      await fetchStaff({ background: true });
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
    const validation = validateResetPasswordForm({
      password: resetPasswordValue,
    });
    if (!validation.ok) {
      setResetError(
        validation.errors.password ?? "Please enter a valid new password.",
      );
      focusFirstInvalidField({ password: "reset-staff-pw-input" }, "password");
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
        await fetchStaff({ background: true });
        setResetTarget(null);
        toast.success(
          `Password reset simulated for ${resetTarget.full_name} in Demo Sandbox.`,
        );
        return;
      }

      const result = await invokeStaffEdgeFunction({
        action: "reset_password",
        userId: resetTarget.id,
        newPassword: validation.value.password,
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
        await fetchStaff({ background: true });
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
          await fetchStaff({ background: true });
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

        await fetchStaff({ background: true });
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

      await fetchStaff({ background: true });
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
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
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

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchStaff({ background: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Staff
          </button>
        </div>
      </div>

      {/* Inline Metric Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-4 flex items-center gap-3">
          <Users className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#64748B]">Total Staff Accounts</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">
              {staff.length}
            </p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#64748B]">Active Super Admins</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">
              {activeSuperAdminCount}
            </p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <UserCheck className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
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

      {/* Search & Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <search className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 sm:flex-none sm:w-72 min-w-[200px]">
            <label htmlFor="users-search" className="sr-only">
              Search staff by name or email
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="users-search"
              type="search"
              maxLength={SEARCH_MAX_LENGTH}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E]"
            />
          </div>

          <label htmlFor="users-filter-role" className="sr-only">
            Filter by role
          </label>
          <select
            id="users-filter-role"
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value as "All" | UserRole)}
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Roles</option>
            <option value="super_admin">Super Admin</option>
            <option value="health_staff">Health Staff</option>
          </select>

          <label htmlFor="users-filter-status" className="sr-only">
            Filter by account status
          </label>
          <select
            id="users-filter-status"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(
                e.target.value as "All" | "Active" | "Deactivated",
              )
            }
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Deactivated">Deactivated</option>
          </select>
        </search>

        <span className="text-xs font-mono text-[#64748B]">
          Showing {filteredStaff.length} of {staff.length} account
          {staff.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Staff Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="Staff directory table"
          tabIndex={0}
        >
          <table className="w-full min-w-[780px] text-left border-collapse">
            <caption className="sr-only">Staff accounts and role governance</caption>
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Staff Member
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Role
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Status
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold text-[#475569]">
                  Last Updated
                </th>
                <th scope="col" className="px-5 py-3.5 text-xs font-semibold text-[#475569] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
                    <div className="inline-flex items-center gap-2 text-sm text-[#475569]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" aria-hidden="true" />
                      Loading staff directory...
                    </div>
                  </td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-sm text-[#64748B]"
                  >
                    {staff.length === 0
                      ? "No staff accounts found."
                      : "No staff accounts match your filters."}
                  </td>
                </tr>
              ) : (
                filteredStaff.map((member) => {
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
                              : "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              member.is_active ? "bg-[#15803D]" : "bg-[#B91C1C]"
                            }`}
                            aria-hidden="true"
                          />
                          {member.is_active ? "Active" : "Deactivated"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs font-mono text-[#64748B] whitespace-nowrap">
                        {formatDateTime(member.updated_at)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openEditNameModal(member)}
                            title="Edit display name"
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                            Edit Name
                          </button>

                          <button
                            type="button"
                            onClick={() => openResetPasswordModal(member)}
                            title="Set temporary password"
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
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
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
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
                            className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              member.is_active
                                ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]"
                                : "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]"
                            }`}
                          >
                            {member.is_active ? (
                              <>
                                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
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
      <AccessibleModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        preventClose={creatingStaff}
        title="Add Staff Account"
        description="Create a new Health Staff or Super Admin account."
        maxWidthClassName="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={creatingStaff}
              onClick={() => setShowAddModal(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-staff-form"
              disabled={creatingStaff}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {creatingStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              {creatingStaff ? "Creating..." : "Create Staff Account"}
            </button>
          </>
        }
      >
        <form
          id="add-staff-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateStaff();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="add-staff-name"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Full Name <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="add-staff-name"
              name="full_name"
              type="text"
              required
              maxLength={FIELD_LIMITS.personName.max}
              autoComplete="name"
              value={addForm.full_name}
              onChange={(e) => {
                setAddForm({ ...addForm, full_name: e.target.value });
                setAddError(null);
                if (addFieldErrors.full_name) {
                  setAddFieldErrors((prev) => ({
                    ...prev,
                    full_name: undefined,
                  }));
                }
              }}
              placeholder="e.g. Nurse Clara Mendoza"
              aria-invalid={Boolean(addFieldErrors.full_name)}
              aria-describedby={
                addFieldErrors.full_name ? "add-staff-name-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                addFieldErrors.full_name
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {addFieldErrors.full_name && (
              <p
                id="add-staff-name-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {addFieldErrors.full_name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="add-staff-email"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Email Address <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="add-staff-email"
              name="email"
              type="email"
              required
              maxLength={EMAIL_MAX_LENGTH}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={addForm.email}
              onChange={(e) => {
                setAddForm({ ...addForm, email: e.target.value });
                setAddError(null);
                if (addFieldErrors.email) {
                  setAddFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              placeholder="staff@tala-health.org"
              aria-invalid={Boolean(addFieldErrors.email)}
              aria-describedby={
                addFieldErrors.email ? "add-staff-email-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                addFieldErrors.email
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {addFieldErrors.email && (
              <p
                id="add-staff-email-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {addFieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="add-staff-password"
                className="block text-xs font-medium text-[#475569]"
              >
                Temporary Password (8–128 characters){" "}
                <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setAddForm({ ...addForm, password: generateTempPassword() });
                  setShowAddPassword(true);
                  setAddError(null);
                  setAddFieldErrors((prev) => ({
                    ...prev,
                    password: undefined,
                  }));
                }}
                className="inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                Generate
              </button>
            </div>
            <div className="relative">
              <input
                id="add-staff-password"
                name="password"
                type={showAddPassword ? "text" : "password"}
                required
                minLength={PASSWORD_MIN_LENGTH}
                maxLength={PASSWORD_MAX_LENGTH}
                autoComplete="new-password"
                value={addForm.password}
                onChange={(e) => {
                  setAddForm({ ...addForm, password: e.target.value });
                  setAddError(null);
                  if (addFieldErrors.password) {
                    setAddFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }));
                  }
                }}
                placeholder="Enter or generate password"
                aria-invalid={Boolean(addFieldErrors.password)}
                aria-describedby={
                  addFieldErrors.password
                    ? "add-staff-password-error"
                    : undefined
                }
                className={`w-full min-h-[44px] px-3.5 py-2 pr-12 bg-white border rounded-lg text-sm font-mono text-[#0F172A] placeholder:font-sans placeholder:text-[#64748B] transition-colors ${
                  addFieldErrors.password
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowAddPassword((v) => !v)}
                aria-label={showAddPassword ? "Hide password" : "Show password"}
                aria-pressed={showAddPassword}
                aria-controls="add-staff-password"
                className="absolute right-0 inset-y-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer rounded-r-lg"
              >
                {showAddPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {addFieldErrors.password && (
              <p
                id="add-staff-password-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {addFieldErrors.password}
              </p>
            )}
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
              name="role"
              value={addForm.role}
              onChange={(e) => {
                setAddForm({ ...addForm, role: e.target.value as UserRole });
                if (addFieldErrors.role) {
                  setAddFieldErrors((prev) => ({ ...prev, role: undefined }));
                }
              }}
              aria-invalid={Boolean(addFieldErrors.role)}
              aria-describedby={
                addFieldErrors.role ? "add-staff-role-error" : undefined
              }
              className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
            >
              <option value="health_staff">Health Staff</option>
              <option value="super_admin">Super Admin</option>
            </select>
            {addFieldErrors.role && (
              <p
                id="add-staff-role-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {addFieldErrors.role}
              </p>
            )}
          </div>

          {addError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] leading-relaxed"
            >
              {addError}
            </div>
          )}
        </form>
      </AccessibleModal>

      {/* Edit Name Modal */}
      <AccessibleModal
        open={editingMember !== null}
        onClose={() => setEditingMember(null)}
        preventClose={savingName}
        title="Edit Display Name"
        description={editingMember?.email}
        maxWidthClassName="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={savingName}
              onClick={() => setEditingMember(null)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-staff-name-form"
              disabled={savingName}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingName && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Save Name
            </button>
          </>
        }
      >
        <form
          id="edit-staff-name-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveName();
          }}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="edit-staff-name-input"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Full Name <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="edit-staff-name-input"
              name="full_name"
              type="text"
              required
              maxLength={FIELD_LIMITS.personName.max}
              autoComplete="name"
              value={editNameValue}
              onChange={(e) => {
                setEditNameValue(e.target.value);
                if (editNameError) setEditNameError(null);
              }}
              placeholder="Enter staff display name"
              aria-invalid={Boolean(editNameError)}
              aria-describedby={
                editNameError ? "edit-staff-name-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                editNameError
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {editNameError && (
              <p
                id="edit-staff-name-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {editNameError}
              </p>
            )}
          </div>
        </form>
      </AccessibleModal>

      {/* Reset Password Modal */}
      <AccessibleModal
        open={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        preventClose={resettingPassword}
        title="Reset Staff Password"
        description={
          resetTarget
            ? `Set a new temporary password for ${resetTarget.full_name} (${resetTarget.email}).`
            : undefined
        }
        maxWidthClassName="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={resettingPassword}
              onClick={() => setResetTarget(null)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="reset-staff-pw-form"
              disabled={resettingPassword}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {resettingPassword && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              {resettingPassword ? "Updating..." : "Update Password"}
            </button>
          </>
        }
      >
        <form
          id="reset-staff-pw-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleResetPassword();
          }}
          className="space-y-3"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="reset-staff-pw-input"
                className="block text-xs font-medium text-[#475569]"
              >
                New Temporary Password (8–128 characters){" "}
                <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetPasswordValue(generateTempPassword());
                  setShowResetPassword(true);
                  setResetError(null);
                }}
                className="inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 text-xs font-medium text-[#0F766E] hover:text-[#115E59] cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                Generate
              </button>
            </div>
            <div className="relative">
              <input
                id="reset-staff-pw-input"
                name="newPassword"
                type={showResetPassword ? "text" : "password"}
                required
                minLength={PASSWORD_MIN_LENGTH}
                maxLength={PASSWORD_MAX_LENGTH}
                autoComplete="new-password"
                value={resetPasswordValue}
                onChange={(e) => {
                  setResetPasswordValue(e.target.value);
                  if (resetError) setResetError(null);
                }}
                placeholder="Enter or generate password"
                aria-invalid={Boolean(resetError)}
                aria-describedby={
                  resetError ? "reset-staff-pw-error" : undefined
                }
                className={`w-full min-h-[44px] px-3.5 py-2 pr-12 bg-white border rounded-lg text-sm font-mono text-[#0F172A] placeholder:font-sans placeholder:text-[#64748B] transition-colors ${
                  resetError
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowResetPassword((v) => !v)}
                aria-label={
                  showResetPassword ? "Hide password" : "Show password"
                }
                aria-pressed={showResetPassword}
                aria-controls="reset-staff-pw-input"
                className="absolute right-0 inset-y-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer rounded-r-lg"
              >
                {showResetPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {resetError && (
              <p
                id="reset-staff-pw-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5 leading-relaxed"
              >
                {resetError}
              </p>
            )}
          </div>
        </form>
      </AccessibleModal>

      {/* Role / Status Confirmation Dialog */}
      <AccessibleModal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        preventClose={savingId !== null}
        title={pendingAction?.title ?? ""}
        description={pendingAction?.description}
        maxWidthClassName="max-w-md"
        headerLeading={
          <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] shrink-0">
            <AlertTriangle className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
          </div>
        }
        footer={
          <>
            <button
              type="button"
              autoFocus
              disabled={savingId !== null}
              onClick={() => setPendingAction(null)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingId !== null}
              onClick={() => void executeChange()}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingId && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Confirm Change
            </button>
          </>
        }
      />
    </div>
  );
}
