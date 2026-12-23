import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import { matchRoutes } from "react-router";
import { routeDefinitions } from "@/app/routes";
import {
  ADMIN_ROUTE_META,
  getAdminPageTitle,
  getDocumentTitleForPath,
} from "@/app/utils/routeMeta";
import {
  RoleGuard,
  hasRoleGuardAccess,
} from "@/app/components/shared/RoleGuard";
import { NotFoundPage } from "@/app/pages/NotFoundPage";

describe("Admin nested URL routes, 404 fallback, and RBAC guards", () => {
  it("matches /admin index and every nested /admin/* child route cleanly", () => {
    for (const meta of ADMIN_ROUTE_META) {
      const matched = matchRoutes(routeDefinitions, meta.path);
      expect(matched, `Expected route match for ${meta.path}`).not.toBeNull();

      const leaf = matched![matched!.length - 1];
      expect(leaf.route.path).not.toBe("*");

      const adminParent = matched!.find((m) => m.route.path === "/admin");
      expect(
        adminParent,
        `Expected /admin parent layout for ${meta.path}`,
      ).toBeDefined();

      if (meta.path === "/admin") {
        expect(leaf.route.index).toBe(true);
      } else {
        const expectedSegment = meta.path.replace("/admin/", "");
        expect(leaf.route.path).toBe(expectedSegment);
      }
    }
  });

  it("falls back to NotFoundPage on unknown top-level and unknown /admin/* paths", () => {
    for (const unknownPath of ["/unknown-page", "/admin/nonexistent", "/foo/bar"]) {
      const matched = matchRoutes(routeDefinitions, unknownPath);
      expect(matched, `Expected 404 match for ${unknownPath}`).not.toBeNull();
      const leaf = matched![matched!.length - 1];
      expect(leaf.route.path).toBe("*");
      expect(leaf.route.Component).toBe(NotFoundPage);
    }
  });

  it("maps every public, resident, admin, and unknown path to the expected document title", () => {
    expect(getDocumentTitleForPath("/")).toBe("TALA: Offline Health Guide");
    expect(getDocumentTitleForPath("/app")).toBe("Health Guide · TALA");
    expect(getDocumentTitleForPath("/login")).toBe("Staff Portal Sign In · TALA");
    expect(getDocumentTitleForPath("/admin")).toBe("Dashboard · TALA Admin");
    expect(getDocumentTitleForPath("/admin/articles/")).toBe(
      "Articles · TALA Admin",
    );
    expect(getDocumentTitleForPath("/admin/users")).toBe(
      "Staff & Roles · TALA Admin",
    );
    expect(getDocumentTitleForPath("/admin/audit-logs")).toBe(
      "Audit Logs · TALA Admin",
    );
    expect(getDocumentTitleForPath("/does-not-exist")).toBe(
      "Page Not Found · TALA",
    );

    expect(getAdminPageTitle("/admin/triage")).toBe("Triage Protocol");
    expect(getAdminPageTitle("/admin/settings/")).toBe("Settings");
  });

  it("wraps /admin/users and /admin/audit-logs in a super_admin-only RoleGuard", () => {
    for (const restrictedPath of ["/admin/users", "/admin/audit-logs"]) {
      const matched = matchRoutes(routeDefinitions, restrictedPath);
      expect(matched).not.toBeNull();

      const leaf = matched![matched!.length - 1];
      const element = leaf.route.element;
      expect(isValidElement(element)).toBe(true);
      if (isValidElement<{ allowedRoles?: string[] }>(element)) {
        expect(element.type).toBe(RoleGuard);
        expect(element.props.allowedRoles).toEqual(["super_admin"]);
      }
    }
  });

  it("blocks health_staff, unauthenticated users, and deactivated super_admins from super_admin routes", () => {
    expect(
      hasRoleGuardAccess({
        isAuthenticated: true,
        isActive: true,
        role: "health_staff",
        allowedRoles: ["super_admin"],
      }),
    ).toBe(false);

    expect(
      hasRoleGuardAccess({
        isAuthenticated: true,
        isActive: false,
        role: "super_admin",
        allowedRoles: ["super_admin"],
      }),
    ).toBe(false);

    expect(
      hasRoleGuardAccess({
        isAuthenticated: false,
        isActive: true,
        role: "super_admin",
        allowedRoles: ["super_admin"],
      }),
    ).toBe(false);

    expect(
      hasRoleGuardAccess({
        isAuthenticated: true,
        isActive: true,
        role: "super_admin",
        allowedRoles: ["super_admin"],
      }),
    ).toBe(true);
  });
});
