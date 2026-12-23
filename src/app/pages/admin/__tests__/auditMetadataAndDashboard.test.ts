import { describe, expect, it } from "vitest";
import { formatAuditMetadataEntries } from "@/app/pages/admin/AuditLogsPage";
import { deriveTriageStatusCard } from "@/app/pages/admin/DashboardPage";

describe("AuditLogsPage metadata inspector formatting", () => {
  it("formats role transitions, status booleans, and structured fields cleanly", () => {
    const rows = formatAuditMetadataEntries({
      old_role: "health_staff",
      new_role: "super_admin",
      old_is_active: true,
      new_is_active: false,
      clusterCount: 4,
      custom_flag: true,
      empty_field: null,
    });

    expect(rows).toEqual([
      { key: "old_role", label: "Previous Role", value: "Health Staff" },
      { key: "new_role", label: "New Role", value: "Super Admin" },
      { key: "old_is_active", label: "Previous Account Status", value: "Active" },
      { key: "new_is_active", label: "New Account Status", value: "Deactivated" },
      { key: "clusterCount", label: "Symptom Categories", value: "4" },
      { key: "custom_flag", label: "Custom Flag", value: "Yes" },
      { key: "empty_field", label: "Empty Field", value: "None" },
    ]);
  });

  it("returns an empty array for null or empty metadata payloads", () => {
    expect(formatAuditMetadataEntries(null)).toEqual([]);
    expect(formatAuditMetadataEntries(undefined)).toEqual([]);
    expect(formatAuditMetadataEntries({})).toEqual([]);
  });
});

describe("DashboardPage truthful triage status derivation", () => {
  it("reports Offline when live mode loses connectivity", () => {
    const status = deriveTriageStatusCard({
      isLoading: false,
      isDemoMode: false,
      isOnline: false,
      hasLoadError: false,
      triageReady: true,
      triageError: false,
    });
    expect(status.value).toBe("Offline");
  });

  it("reports Check Required when triage_config fetch fails or has no protocol", () => {
    expect(
      deriveTriageStatusCard({
        isLoading: false,
        isDemoMode: false,
        isOnline: true,
        hasLoadError: true,
        triageReady: true,
        triageError: false,
      }).value,
    ).toBe("Check Required");

    expect(
      deriveTriageStatusCard({
        isLoading: false,
        isDemoMode: false,
        isOnline: true,
        hasLoadError: false,
        triageReady: false,
        triageError: false,
      }).value,
    ).toBe("Check Required");
  });

  it("reports Online when online and triage_config is verified ready", () => {
    const status = deriveTriageStatusCard({
      isLoading: false,
      isDemoMode: false,
      isOnline: true,
      hasLoadError: false,
      triageReady: true,
      triageError: false,
    });
    expect(status.value).toBe("Online");
  });
});
