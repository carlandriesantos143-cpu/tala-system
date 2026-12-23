import { describe, it, expect, beforeEach } from "vitest";
import {
  addDemoStaff,
  demoSandbox,
  resetDemoSandbox,
} from "../demoSandbox";

const superAdminActor = {
  id: "demo-user-super-admin",
  email: "superadmin@tala-health.demo",
  role: "super_admin" as const,
};

describe("demoSandbox — staff lifecycle & audit parity", () => {
  beforeEach(() => {
    resetDemoSandbox();
  });

  it("adds a new active staff member, normalizes email, and records an INSERT audit log", () => {
    const initialCount = demoSandbox.getStaff().length;
    const created = addDemoStaff(
      {
        full_name: "  Nurse Clara Mendoza  ",
        email: "  Clara.Mendoza@Tala-Health.Demo  ",
        role: "health_staff",
      },
      superAdminActor,
    );

    expect(created.full_name).toBe("Nurse Clara Mendoza");
    expect(created.email).toBe("clara.mendoza@tala-health.demo");
    expect(created.role).toBe("health_staff");
    expect(created.is_active).toBe(true);
    expect(demoSandbox.getStaff()).toHaveLength(initialCount + 1);

    const latestAudit = demoSandbox.getAuditLogs()[0];
    expect(latestAudit.action).toBe("INSERT");
    expect(latestAudit.target_table).toBe("bhw_users");
    expect(latestAudit.target_id).toBe(created.id);
    expect(latestAudit.actor_email).toBe(superAdminActor.email);
  });

  it("rejects duplicate emails, invalid emails, and blank names", () => {
    expect(() =>
      addDemoStaff(
        { full_name: "   ", email: "new@tala.demo", role: "health_staff" },
        superAdminActor,
      ),
    ).toThrow(/full name/i);

    expect(() =>
      addDemoStaff(
        { full_name: "Valid Name", email: "not-an-email", role: "health_staff" },
        superAdminActor,
      ),
    ).toThrow(/valid email/i);

    expect(() =>
      addDemoStaff(
        {
          full_name: "Duplicate",
          email: "STAFF@TALA-HEALTH.DEMO",
          role: "health_staff",
        },
        superAdminActor,
      ),
    ).toThrow(/already exists/i);
  });

  it("updates staff name/status and logs simulated password resets in audit_logs", () => {
    const target = demoSandbox.getStaff().find((s) => s.email === "staff@tala-health.demo")!;

    const renamed = demoSandbox.updateStaff(
      target.id,
      { full_name: "Maria Santos-Reyes (Demo)" },
      superAdminActor,
      `Updated display name for ${target.email}`,
    );
    expect(renamed?.full_name).toBe("Maria Santos-Reyes (Demo)");

    const afterReset = demoSandbox.resetStaffPassword(target.id, superAdminActor);
    expect(afterReset?.id).toBe(target.id);

    const latestAudit = demoSandbox.getAuditLogs()[0];
    expect(latestAudit.action).toBe("UPDATE");
    expect(latestAudit.target_table).toBe("bhw_users");
    expect(latestAudit.metadata.password_reset).toBe(true);
  });

  it("supports 1-click status toggles for articles, contacts, and alerts with audit metadata", () => {
    const article = demoSandbox.getArticles()[0];
    const origArticleStatus = article.status;
    const toggledArticle = demoSandbox.toggleArticleStatus(article.id, superAdminActor);
    expect(toggledArticle?.status).toBe(
      origArticleStatus === "Published" ? "Draft" : "Published",
    );
    const articleAudit = demoSandbox.getAuditLogs()[0];
    expect(articleAudit.target_table).toBe("health_articles");
    expect(articleAudit.metadata.old_status).toBe(origArticleStatus);
    expect(articleAudit.metadata.new_status).toBe(toggledArticle?.status);

    const contact = demoSandbox.getContacts()[0];
    const origContactStatus = contact.status;
    const toggledContact = demoSandbox.toggleContactStatus(contact.id, superAdminActor);
    expect(toggledContact?.status).toBe(
      origContactStatus === "Active" ? "Inactive" : "Active",
    );
    const contactAudit = demoSandbox.getAuditLogs()[0];
    expect(contactAudit.target_table).toBe("emergency_contacts");
    expect(contactAudit.metadata.old_status).toBe(origContactStatus);
    expect(contactAudit.metadata.new_status).toBe(toggledContact?.status);

    const activeAlert = demoSandbox.getAlerts().find((a) => a.status === "Active")!;
    const resolvedAlert = demoSandbox.toggleAlertStatus(activeAlert.id, superAdminActor);
    expect(resolvedAlert?.status).toBe("Resolved");
    const resolveAudit = demoSandbox.getAuditLogs()[0];
    expect(resolveAudit.target_table).toBe("health_alerts");
    expect(resolveAudit.metadata.old_status).toBe("Active");
    expect(resolveAudit.metadata.new_status).toBe("Resolved");

    const reactivatedAlert = demoSandbox.toggleAlertStatus(activeAlert.id, superAdminActor);
    expect(reactivatedAlert?.status).toBe("Active");
    expect(demoSandbox.getAuditLogs()[0].metadata.new_status).toBe("Active");
  });
});
