export type UserRole = "super_admin" | "health_staff";

export interface StaffAccountState {
  id?: string;
  role?: UserRole | null;
  is_active?: boolean;
}

export const DEACTIVATED_ACCOUNT_MESSAGE =
  "This staff account is deactivated. Contact a Super Admin.";

export function normalizeUserRole(raw: unknown): UserRole | null {
  if (raw === "super_admin" || raw === "health_staff") {
    return raw;
  }
  return null;
}

/**
 * Fail-closed check: an account is authorized for staff portal access ONLY if
 * it has a valid role AND `is_active === true`.
 */
export function isActiveStaffAccount(
  account: StaffAccountState | null | undefined,
): boolean {
  if (!account) return false;
  return account.is_active === true && normalizeUserRole(account.role) !== null;
}

export function canManageUsers(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export function canEditTriageConfig(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export function canViewAuditLogs(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export function canDeleteContent(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export function canEditContent(role: UserRole | null | undefined): boolean {
  return role === "super_admin" || role === "health_staff";
}

export function getRoleLabel(role: UserRole | null | undefined): string {
  if (role === "super_admin") return "Super Admin";
  if (role === "health_staff") return "Health Staff";
  return "Guest";
}

/**
 * Pure guard mirroring the database trigger `trg_prevent_priv_escalation`:
 * - Only active Super Admins may modify staff roles or active status.
 * - Super Admins cannot demote or deactivate themselves.
 * - The last remaining active Super Admin cannot be demoted or deactivated.
 */
export function canModifyTargetStaff(params: {
  actorId: string;
  actorRole: UserRole | null | undefined;
  actorIsActive: boolean;
  targetId: string;
  targetCurrentRole: UserRole;
  targetCurrentActive: boolean;
  nextRole: UserRole;
  nextActive: boolean;
  activeSuperAdminCount: number;
}): { allowed: boolean; reason?: string } {
  const {
    actorId,
    actorRole,
    actorIsActive,
    targetId,
    targetCurrentRole,
    targetCurrentActive,
    nextRole,
    nextActive,
    activeSuperAdminCount,
  } = params;

  if (!actorIsActive || actorRole !== "super_admin") {
    return {
      allowed: false,
      reason: "Only an active Super Admin can manage staff roles or status.",
    };
  }

  const changingPrivileges =
    nextRole !== targetCurrentRole || nextActive !== targetCurrentActive;

  if (!changingPrivileges) {
    return { allowed: true };
  }

  if (actorId === targetId) {
    return {
      allowed: false,
      reason: "You cannot demote or deactivate your own Super Admin account.",
    };
  }

  const removingActiveSuperAdmin =
    targetCurrentRole === "super_admin" &&
    targetCurrentActive &&
    (nextRole !== "super_admin" || !nextActive);

  if (removingActiveSuperAdmin && activeSuperAdminCount <= 1) {
    return {
      allowed: false,
      reason: "At least one active Super Admin must remain active.",
    };
  }

  return { allowed: true };
}
