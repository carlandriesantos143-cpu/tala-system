import {
  FALLBACK_ALERTS,
  FALLBACK_ARTICLES,
  FALLBACK_CONTACTS,
} from "../constants/fallbackSeed";
import { initialData } from "../triage/initialData";
import type { TriageFlowData } from "../triage/types";
import type { UserRole } from "../utils/permissions";

export interface DemoStaffRecord {
  id: string;
  full_name: string;
  email: string;
  barangay: string;
  city: string;
  province: string;
  health_center: string;
  region: string;
  role: UserRole;
  is_active: boolean;
  updated_at: string;
}

export interface DemoArticleRecord {
  id: string;
  title: string;
  content: string;
  category: string;
  status: "Published" | "Draft";
  created_at: string;
  created_by: string;
}

export interface DemoAlertRecord {
  id: string;
  title: string;
  description: string;
  priority: "Critical" | "High" | "Medium" | "Low";
  status: "Active" | "Resolved" | "Monitoring";
  area: string;
  date: string;
  source: string;
  created_at: string;
}

export interface DemoContactRecord {
  id: string;
  name: string;
  role: string;
  facility: string;
  phone: string;
  location: string;
  status: "Active" | "Inactive";
  type: "Hospital" | "Health Center" | "Emergency" | "Government";
}

export interface DemoTriageSession {
  id: string;
  urgency_result: string | null;
  age_group: string | null;
  user_type: string | null;
  red_flag_count: number;
  flagged_clusters: string[];
  completed: boolean;
  is_offline: boolean;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string | null;
  actor_email: string;
  actor_role: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  target_table: string;
  target_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

const DEMO_SUPER_ADMIN_ID = "demo-user-super-admin";
const DEMO_HEALTH_STAFF_ID = "demo-user-health-staff";

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function createInitialState() {
  const staff: DemoStaffRecord[] = [
    {
      id: DEMO_SUPER_ADMIN_ID,
      full_name: "Dr. Elena Santos (Demo)",
      email: "superadmin@tala-health.demo",
      barangay: "Demo Community",
      city: "Sample Municipality",
      province: "Demo Province",
      health_center: "Community Health Station (Demo)",
      region: "Demo Environment",
      role: "super_admin",
      is_active: true,
      updated_at: hoursAgo(2),
    },
    {
      id: DEMO_HEALTH_STAFF_ID,
      full_name: "Maria Reyes (Demo)",
      email: "staff@tala-health.demo",
      barangay: "Demo Community",
      city: "Sample Municipality",
      province: "Demo Province",
      health_center: "Community Health Station (Demo)",
      region: "Demo Environment",
      role: "health_staff",
      is_active: true,
      updated_at: hoursAgo(6),
    },
    {
      id: "demo-user-staff-2",
      full_name: "Jose Bautista (Demo)",
      email: "jose.bautista@tala-health.demo",
      barangay: "Demo Community",
      city: "Sample Municipality",
      province: "Demo Province",
      health_center: "Community Health Station (Demo)",
      region: "Demo Environment",
      role: "health_staff",
      is_active: true,
      updated_at: daysAgo(2),
    },
    {
      id: "demo-user-staff-inactive",
      full_name: "Carlo Mendoza (Demo)",
      email: "carlo.mendoza@tala-health.demo",
      barangay: "Demo Community",
      city: "Sample Municipality",
      province: "Demo Province",
      health_center: "Community Health Station (Demo)",
      region: "Demo Environment",
      role: "health_staff",
      is_active: false,
      updated_at: daysAgo(9),
    },
  ];

  const articles: DemoArticleRecord[] = [
    ...FALLBACK_ARTICLES.map((a, idx) => ({
      id: a.id,
      title: a.title,
      content: a.content,
      category: a.category,
      status: "Published" as const,
      created_at: daysAgo(idx + 1),
      created_by: DEMO_SUPER_ADMIN_ID,
    })),
    {
      id: "demo-article-heat-draft",
      title: "Heat Index & Hydration Checklist (Draft)",
      content:
        "Stay in shaded areas between 10:00 AM and 3:00 PM, drink clean water regularly, and watch for dizziness or heat exhaustion.",
      category: "Prevention",
      status: "Draft",
      created_at: hoursAgo(5),
      created_by: DEMO_HEALTH_STAFF_ID,
    },
  ];

  const alerts: DemoAlertRecord[] = [
    ...FALLBACK_ALERTS.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      priority: (a.priority as DemoAlertRecord["priority"]) || "Medium",
      status: (a.status as DemoAlertRecord["status"]) || "Active",
      area: a.area,
      date: new Date().toISOString().slice(0, 10),
      source: a.source,
      created_at: hoursAgo(4),
    })),
    {
      id: "demo-alert-dengue",
      title: "Dengue 5S Clean-Up Advisory (Sample)",
      description:
        "Inspect water containers around the home weekly and seek early consultation for persistent fever.",
      priority: "High",
      status: "Active",
      area: "Demo Community",
      date: daysAgo(2).slice(0, 10),
      source: "Public Health Reference (DOH 5S)",
      created_at: daysAgo(2),
    },
    {
      id: "demo-alert-water-resolved",
      title: "Scheduled Water Service Interruption (Resolved Sample)",
      description:
        "Water supply has resumed. Flush faucets for 1 minute before storing drinking water.",
      priority: "Low",
      status: "Resolved",
      area: "Demo Community",
      date: daysAgo(7).slice(0, 10),
      source: "Community Utility Notice (Demo)",
      created_at: daysAgo(7),
    },
  ];

  const contacts: DemoContactRecord[] = FALLBACK_CONTACTS.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    facility: c.facility,
    phone: c.phone,
    location: c.location,
    status: (c.status as "Active" | "Inactive") || "Active",
    type: (c.type as DemoContactRecord["type"]) || "Health Center",
  }));

  const triageConfig: TriageFlowData = structuredClone(initialData);

  const sessions: DemoTriageSession[] = [
    { id: "demo-s-1", urgency_result: "Emergency", age_group: "Infant", user_type: "Resident / Caregiver", red_flag_count: 1, flagged_clusters: ["Fever & Infection"], completed: true, is_offline: true, created_at: hoursAgo(3) },
    { id: "demo-s-2", urgency_result: "Urgent", age_group: "Adult", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Fever & Infection"], completed: true, is_offline: false, created_at: hoursAgo(8) },
    { id: "demo-s-3", urgency_result: "Semi-Urgent", age_group: "Young Child", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Respiratory"], completed: true, is_offline: true, created_at: daysAgo(1) },
    { id: "demo-s-4", urgency_result: "Non-Urgent", age_group: "Adult", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Gastrointestinal"], completed: true, is_offline: false, created_at: daysAgo(2) },
    { id: "demo-s-5", urgency_result: "Urgent", age_group: "Elderly", user_type: "Community Health Worker", red_flag_count: 0, flagged_clusters: ["Respiratory"], completed: true, is_offline: true, created_at: daysAgo(3) },
    { id: "demo-s-6", urgency_result: "Non-Urgent", age_group: "Child", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Fever & Infection"], completed: true, is_offline: false, created_at: daysAgo(5) },
    { id: "demo-s-7", urgency_result: null, age_group: "Adult", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: [], completed: false, is_offline: false, created_at: daysAgo(6) },
    { id: "demo-s-8", urgency_result: "Semi-Urgent", age_group: "Adult", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Gastrointestinal"], completed: true, is_offline: true, created_at: daysAgo(10) },
    { id: "demo-s-9", urgency_result: "Emergency", age_group: "Adult", user_type: "Community Health Worker", red_flag_count: 2, flagged_clusters: ["Maternal Health"], completed: true, is_offline: true, created_at: daysAgo(14) },
    { id: "demo-s-10", urgency_result: "Non-Urgent", age_group: "Adolescent", user_type: "Resident / Caregiver", red_flag_count: 0, flagged_clusters: ["Respiratory"], completed: true, is_offline: false, created_at: daysAgo(18) },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: "demo-audit-1",
      actor_id: DEMO_SUPER_ADMIN_ID,
      actor_email: "superadmin@tala-health.demo",
      actor_role: "super_admin",
      action: "UPDATE",
      target_table: "triage_config",
      target_id: "seed-triage-default",
      summary: "UPDATE clinical triage protocol configuration",
      metadata: { schemaVersion: 2, clusterCount: 4, redFlagCount: 10 },
      created_at: hoursAgo(2),
    },
    {
      id: "demo-audit-2",
      actor_id: DEMO_HEALTH_STAFF_ID,
      actor_email: "staff@tala-health.demo",
      actor_role: "health_staff",
      action: "INSERT",
      target_table: "health_articles",
      target_id: "demo-article-heat-draft",
      summary: 'INSERT article "Heat Index & Hydration Checklist (Draft)" (Draft)',
      metadata: { category: "Prevention", status: "Draft" },
      created_at: hoursAgo(5),
    },
    {
      id: "demo-audit-3",
      actor_id: DEMO_HEALTH_STAFF_ID,
      actor_email: "staff@tala-health.demo",
      actor_role: "health_staff",
      action: "INSERT",
      target_table: "health_alerts",
      target_id: "demo-alert-dengue",
      summary: 'INSERT alert "Dengue 5S Clean-Up Advisory (Sample)" [High / Active]',
      metadata: { priority: "High", status: "Active" },
      created_at: daysAgo(2),
    },
    {
      id: "demo-audit-4",
      actor_id: DEMO_SUPER_ADMIN_ID,
      actor_email: "superadmin@tala-health.demo",
      actor_role: "super_admin",
      action: "UPDATE",
      target_table: "bhw_users",
      target_id: "demo-user-staff-inactive",
      summary: "Deactivated staff account carlo.mendoza@tala-health.demo",
      metadata: { old_is_active: true, new_is_active: false },
      created_at: daysAgo(9),
    },
  ];

  return { staff, articles, alerts, contacts, triageConfig, sessions, auditLogs };
}

let state = createInitialState();

export function resetDemoSandbox(): void {
  state = createInitialState();
}

export function getDemoActorProfile(role: UserRole): DemoStaffRecord {
  const targetId =
    role === "super_admin" ? DEMO_SUPER_ADMIN_ID : DEMO_HEALTH_STAFF_ID;
  return (
    state.staff.find((s) => s.id === targetId) ?? state.staff[0]
  );
}

export function recordDemoAudit(entry: {
  actor_id: string | null;
  actor_email: string;
  actor_role: string;
  action: "INSERT" | "UPDATE" | "DELETE";
  target_table: string;
  target_id: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): AuditLogRecord {
  const record: AuditLogRecord = {
    id: `demo-audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor_id: entry.actor_id,
    actor_email: entry.actor_email,
    actor_role: entry.actor_role,
    action: entry.action,
    target_table: entry.target_table,
    target_id: entry.target_id,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
    created_at: new Date().toISOString(),
  };
  state.auditLogs = [record, ...state.auditLogs];
  return record;
}

export function addDemoStaff(
  input: { full_name: string; email: string; role: UserRole },
  actor: { id: string; email: string; role: UserRole },
): DemoStaffRecord {
  const fullName = input.full_name.trim();
  const normalizedEmail = input.email.trim().toLowerCase();

  if (!fullName) {
    throw new Error("Full name is required.");
  }
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("A valid email address is required.");
  }
  if (state.staff.some((s) => s.email.toLowerCase() === normalizedEmail)) {
    throw new Error("A staff account with this email already exists.");
  }

  const nowIso = new Date().toISOString();
  const created: DemoStaffRecord = {
    id: `demo-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    full_name: fullName,
    email: normalizedEmail,
    barangay: "Demo Community",
    city: "Sample Municipality",
    province: "Demo Province",
    health_center: "Community Health Station (Demo)",
    region: "Demo Environment",
    role: input.role,
    is_active: true,
    updated_at: nowIso,
  };

  state.staff = [...state.staff, created];
  recordDemoAudit({
    actor_id: actor.id,
    actor_email: actor.email,
    actor_role: actor.role,
    action: "INSERT",
    target_table: "bhw_users",
    target_id: created.id,
    summary: `INSERT staff profile ${created.email}`,
    metadata: {
      email: created.email,
      old_role: null,
      new_role: created.role,
      old_is_active: null,
      new_is_active: true,
    },
  });
  return created;
}

export const demoSandbox = {
  getStaff: (): DemoStaffRecord[] => [...state.staff],
  addStaff: addDemoStaff,
  updateStaff: (
    id: string,
    patch: Partial<DemoStaffRecord>,
    actor: { id: string; email: string; role: UserRole },
    summary: string,
    metadata?: Record<string, unknown>,
  ): DemoStaffRecord | null => {
    const idx = state.staff.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const updated: DemoStaffRecord = {
      ...state.staff[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    state.staff = state.staff.map((s) => (s.id === id ? updated : s));
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "bhw_users",
      target_id: id,
      summary,
      metadata,
    });
    return updated;
  },
  resetStaffPassword: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): DemoStaffRecord | null => {
    const target = state.staff.find((s) => s.id === id);
    if (!target) return null;
    const updated: DemoStaffRecord = {
      ...target,
      updated_at: new Date().toISOString(),
    };
    state.staff = state.staff.map((s) => (s.id === id ? updated : s));
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "bhw_users",
      target_id: id,
      summary: `Reset password for staff account ${target.email} (Sandbox)`,
      metadata: { email: target.email, password_reset: true },
    });
    return updated;
  },

  getArticles: (): DemoArticleRecord[] => [...state.articles],
  saveArticle: (
    payload: Omit<DemoArticleRecord, "id" | "created_at">,
    editingId: string | null,
    actor: { id: string; email: string; role: UserRole },
  ): DemoArticleRecord => {
    if (editingId) {
      const existing = state.articles.find((a) => a.id === editingId);
      const updated: DemoArticleRecord = {
        id: editingId,
        created_at: existing?.created_at ?? new Date().toISOString(),
        ...payload,
      };
      state.articles = state.articles.map((a) => (a.id === editingId ? updated : a));
      recordDemoAudit({
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: "UPDATE",
        target_table: "health_articles",
        target_id: editingId,
        summary: `UPDATE article "${payload.title}" (${payload.status})`,
        metadata: {
          title: payload.title,
          category: payload.category,
          old_status: existing?.status ?? null,
          new_status: payload.status,
        },
      });
      return updated;
    }
    const created: DemoArticleRecord = {
      id: `demo-article-${Date.now()}`,
      created_at: new Date().toISOString(),
      ...payload,
    };
    state.articles = [created, ...state.articles];
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "INSERT",
      target_table: "health_articles",
      target_id: created.id,
      summary: `INSERT article "${payload.title}" (${payload.status})`,
      metadata: {
        title: payload.title,
        category: payload.category,
        status: payload.status,
      },
    });
    return created;
  },
  toggleArticleStatus: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): DemoArticleRecord | null => {
    const existing = state.articles.find((a) => a.id === id);
    if (!existing) return null;
    const nextStatus: DemoArticleRecord["status"] =
      existing.status === "Published" ? "Draft" : "Published";
    const updated: DemoArticleRecord = { ...existing, status: nextStatus };
    state.articles = state.articles.map((a) => (a.id === id ? updated : a));
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "health_articles",
      target_id: id,
      summary: `UPDATE article "${existing.title}" (${existing.status} to ${nextStatus})`,
      metadata: {
        title: existing.title,
        category: existing.category,
        old_status: existing.status,
        new_status: nextStatus,
      },
    });
    return updated;
  },
  deleteArticle: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): void => {
    const existing = state.articles.find((a) => a.id === id);
    state.articles = state.articles.filter((a) => a.id !== id);
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "DELETE",
      target_table: "health_articles",
      target_id: id,
      summary: `DELETE article "${existing?.title ?? id}"`,
      metadata: {
        title: existing?.title ?? null,
        category: existing?.category ?? null,
        status: existing?.status ?? null,
      },
    });
  },

  getAlerts: (): DemoAlertRecord[] => [...state.alerts],
  saveAlert: (
    payload: Omit<DemoAlertRecord, "id" | "created_at">,
    editingId: string | null,
    actor: { id: string; email: string; role: UserRole },
  ): DemoAlertRecord => {
    if (editingId) {
      const existing = state.alerts.find((a) => a.id === editingId);
      const updated: DemoAlertRecord = {
        id: editingId,
        created_at: existing?.created_at ?? new Date().toISOString(),
        ...payload,
      };
      state.alerts = state.alerts.map((a) => (a.id === editingId ? updated : a));
      recordDemoAudit({
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: "UPDATE",
        target_table: "health_alerts",
        target_id: editingId,
        summary: `UPDATE alert "${payload.title}" [${payload.priority} / ${payload.status}]`,
        metadata: {
          title: payload.title,
          priority: payload.priority,
          old_status: existing?.status ?? null,
          new_status: payload.status,
          area: payload.area,
        },
      });
      return updated;
    }
    const created: DemoAlertRecord = {
      id: `demo-alert-${Date.now()}`,
      created_at: new Date().toISOString(),
      ...payload,
    };
    state.alerts = [created, ...state.alerts];
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "INSERT",
      target_table: "health_alerts",
      target_id: created.id,
      summary: `INSERT alert "${payload.title}" [${payload.priority} / ${payload.status}]`,
      metadata: {
        title: payload.title,
        priority: payload.priority,
        status: payload.status,
        area: payload.area,
      },
    });
    return created;
  },
  toggleAlertStatus: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): DemoAlertRecord | null => {
    const existing = state.alerts.find((a) => a.id === id);
    if (!existing) return null;
    const nextStatus: DemoAlertRecord["status"] =
      existing.status === "Resolved" ? "Active" : "Resolved";
    const updated: DemoAlertRecord = { ...existing, status: nextStatus };
    state.alerts = state.alerts.map((a) => (a.id === id ? updated : a));
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "health_alerts",
      target_id: id,
      summary: `UPDATE alert "${existing.title}" (${existing.status} to ${nextStatus})`,
      metadata: {
        title: existing.title,
        priority: existing.priority,
        old_status: existing.status,
        new_status: nextStatus,
        area: existing.area,
      },
    });
    return updated;
  },
  deleteAlert: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): void => {
    const existing = state.alerts.find((a) => a.id === id);
    state.alerts = state.alerts.filter((a) => a.id !== id);
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "DELETE",
      target_table: "health_alerts",
      target_id: id,
      summary: `DELETE alert "${existing?.title ?? id}"`,
      metadata: {
        title: existing?.title ?? null,
        priority: existing?.priority ?? null,
        status: existing?.status ?? null,
        area: existing?.area ?? null,
      },
    });
  },

  getContacts: (): DemoContactRecord[] => [...state.contacts],
  saveContact: (
    payload: Omit<DemoContactRecord, "id">,
    editingId: string | null,
    actor: { id: string; email: string; role: UserRole },
  ): DemoContactRecord => {
    if (editingId) {
      const existing = state.contacts.find((c) => c.id === editingId);
      const updated: DemoContactRecord = { id: editingId, ...payload };
      state.contacts = state.contacts.map((c) => (c.id === editingId ? updated : c));
      recordDemoAudit({
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: "UPDATE",
        target_table: "emergency_contacts",
        target_id: editingId,
        summary: `UPDATE contact "${payload.name}" (${payload.status})`,
        metadata: {
          name: payload.name,
          type: payload.type,
          phone: payload.phone,
          old_status: existing?.status ?? null,
          new_status: payload.status,
        },
      });
      return updated;
    }
    const created: DemoContactRecord = {
      id: `demo-contact-${Date.now()}`,
      ...payload,
    };
    state.contacts = [...state.contacts, created].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "INSERT",
      target_table: "emergency_contacts",
      target_id: created.id,
      summary: `INSERT contact "${payload.name}" (${payload.status})`,
      metadata: {
        name: payload.name,
        type: payload.type,
        phone: payload.phone,
        status: payload.status,
      },
    });
    return created;
  },
  toggleContactStatus: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): DemoContactRecord | null => {
    const existing = state.contacts.find((c) => c.id === id);
    if (!existing) return null;
    const nextStatus: DemoContactRecord["status"] =
      existing.status === "Active" ? "Inactive" : "Active";
    const updated: DemoContactRecord = { ...existing, status: nextStatus };
    state.contacts = state.contacts.map((c) => (c.id === id ? updated : c));
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "emergency_contacts",
      target_id: id,
      summary: `UPDATE contact "${existing.name}" (${existing.status} to ${nextStatus})`,
      metadata: {
        name: existing.name,
        type: existing.type,
        phone: existing.phone,
        old_status: existing.status,
        new_status: nextStatus,
      },
    });
    return updated;
  },
  deleteContact: (
    id: string,
    actor: { id: string; email: string; role: UserRole },
  ): void => {
    const existing = state.contacts.find((c) => c.id === id);
    state.contacts = state.contacts.filter((c) => c.id !== id);
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "DELETE",
      target_table: "emergency_contacts",
      target_id: id,
      summary: `DELETE contact "${existing?.name ?? id}"`,
      metadata: {
        name: existing?.name ?? null,
        type: existing?.type ?? null,
        status: existing?.status ?? null,
      },
    });
  },

  getTriageConfig: (): TriageFlowData => structuredClone(state.triageConfig),
  saveTriageConfig: (
    next: TriageFlowData,
    actor: { id: string; email: string; role: UserRole },
  ): void => {
    state.triageConfig = structuredClone(next);
    recordDemoAudit({
      actor_id: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: "UPDATE",
      target_table: "triage_config",
      target_id: "seed-triage-default",
      summary: "UPDATE clinical triage protocol configuration (Sandbox)",
      metadata: {
        schemaVersion: next.schemaVersion ?? 2,
        clusterCount: next.symptomClusters.length,
        redFlagCount: next.redFlags.length,
        ageGroupCount: next.ageGroups.length,
      },
    });
  },

  getSessions: (): DemoTriageSession[] => [...state.sessions],
  getAuditLogs: (): AuditLogRecord[] => [...state.auditLogs],
};
