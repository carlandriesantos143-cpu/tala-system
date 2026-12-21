import { describe, it, expect } from "vitest";
import {
  canDeleteContent,
  canEditContent,
  canEditTriageConfig,
  canManageUsers,
  canModifyTargetStaff,
  canViewAuditLogs,
  getRoleLabel,
  isActiveStaffAccount,
  normalizeUserRole,
} from "../permissions";

describe("RBAC permissions — Super Admin vs Health Staff", () => {
  it("grants full governance and delete rights to super_admin", () => {
    expect(canManageUsers("super_admin")).toBe(true);
    expect(canEditTriageConfig("super_admin")).toBe(true);
    expect(canViewAuditLogs("super_admin")).toBe(true);
    expect(canDeleteContent("super_admin")).toBe(true);
    expect(canEditContent("super_admin")).toBe(true);
    expect(getRoleLabel("super_admin")).toBe("Super Admin");
  });

  it("restricts health_staff to content editing and blocks Super Admin capabilities", () => {
    expect(canEditContent("health_staff")).toBe(true);
    expect(canManageUsers("health_staff")).toBe(false);
    expect(canEditTriageConfig("health_staff")).toBe(false);
    expect(canViewAuditLogs("health_staff")).toBe(false);
    expect(canDeleteContent("health_staff")).toBe(false);
    expect(getRoleLabel("health_staff")).toBe("Health Staff");
  });

  it("denies all staff permissions for null, undefined, or unrecognized roles", () => {
    expect(normalizeUserRole("super_admin")).toBe("super_admin");
    expect(normalizeUserRole("health_staff")).toBe("health_staff");
    expect(normalizeUserRole("admin")).toBeNull();
    expect(normalizeUserRole("editor")).toBeNull();
    expect(normalizeUserRole("viewer")).toBeNull();
    expect(normalizeUserRole(undefined)).toBeNull();

    expect(canEditContent(null)).toBe(false);
    expect(canManageUsers(undefined)).toBe(false);
    expect(canEditTriageConfig(null)).toBe(false);
    expect(canViewAuditLogs(null)).toBe(false);
    expect(canDeleteContent(null)).toBe(false);
    expect(getRoleLabel(null)).toBe("Guest");
  });
});

describe("Deactivated-account fail-closed lockout", () => {
  it("allows only active accounts with a canonical role", () => {
    expect(
      isActiveStaffAccount({ role: "super_admin", is_active: true }),
    ).toBe(true);
    expect(
      isActiveStaffAccount({ role: "health_staff", is_active: true }),
    ).toBe(true);
  });

  it("denies deactivated accounts regardless of role", () => {
    expect(
      isActiveStaffAccount({ role: "super_admin", is_active: false }),
    ).toBe(false);
    expect(
      isActiveStaffAccount({ role: "health_staff", is_active: false }),
    ).toBe(false);
    expect(isActiveStaffAccount({ role: null, is_active: true })).toBe(false);
    expect(isActiveStaffAccount(null)).toBe(false);
  });
});

describe("Staff governance guardrails (canModifyTargetStaff)", () => {
  it("blocks health_staff or deactivated actors from modifying anyone", () => {
    const res1 = canModifyTargetStaff({
      actorId: "u-staff",
      actorRole: "health_staff",
      actorIsActive: true,
      targetId: "u-other",
      targetCurrentRole: "health_staff",
      targetCurrentActive: true,
      nextRole: "super_admin",
      nextActive: true,
      activeSuperAdminCount: 2,
    });
    expect(res1.allowed).toBe(false);

    const res2 = canModifyTargetStaff({
      actorId: "u-admin",
      actorRole: "super_admin",
      actorIsActive: false,
      targetId: "u-other",
      targetCurrentRole: "health_staff",
      targetCurrentActive: true,
      nextRole: "health_staff",
      nextActive: false,
      activeSuperAdminCount: 2,
    });
    expect(res2.allowed).toBe(false);
  });

  it("blocks Super Admin self-demotion and self-deactivation", () => {
    const selfDemote = canModifyTargetStaff({
      actorId: "u-admin-1",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-admin-1",
      targetCurrentRole: "super_admin",
      targetCurrentActive: true,
      nextRole: "health_staff",
      nextActive: true,
      activeSuperAdminCount: 2,
    });
    expect(selfDemote.allowed).toBe(false);

    const selfDeactivate = canModifyTargetStaff({
      actorId: "u-admin-1",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-admin-1",
      targetCurrentRole: "super_admin",
      targetCurrentActive: true,
      nextRole: "super_admin",
      nextActive: false,
      activeSuperAdminCount: 2,
    });
    expect(selfDeactivate.allowed).toBe(false);
  });

  it("blocks demoting or deactivating the last active Super Admin", () => {
    const lastAdminDemote = canModifyTargetStaff({
      actorId: "u-admin-2",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-admin-1",
      targetCurrentRole: "super_admin",
      targetCurrentActive: true,
      nextRole: "health_staff",
      nextActive: true,
      activeSuperAdminCount: 1,
    });
    expect(lastAdminDemote.allowed).toBe(false);
  });

  it("permits active Super Admin to promote, demote another Super Admin (>1 active), or toggle staff status", () => {
    const promote = canModifyTargetStaff({
      actorId: "u-admin-1",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-staff-1",
      targetCurrentRole: "health_staff",
      targetCurrentActive: true,
      nextRole: "super_admin",
      nextActive: true,
      activeSuperAdminCount: 1,
    });
    expect(promote.allowed).toBe(true);

    const deactivateStaff = canModifyTargetStaff({
      actorId: "u-admin-1",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-staff-1",
      targetCurrentRole: "health_staff",
      targetCurrentActive: true,
      nextRole: "health_staff",
      nextActive: false,
      activeSuperAdminCount: 1,
    });
    expect(deactivateStaff.allowed).toBe(true);

    const demoteSecondAdmin = canModifyTargetStaff({
      actorId: "u-admin-1",
      actorRole: "super_admin",
      actorIsActive: true,
      targetId: "u-admin-2",
      targetCurrentRole: "super_admin",
      targetCurrentActive: true,
      nextRole: "health_staff",
      nextActive: true,
      activeSuperAdminCount: 2,
    });
    expect(demoteSecondAdmin.allowed).toBe(true);
  });
});
