import type {
  BranchOutcome,
  BranchTarget,
  Urgency,
} from "../triage/types";
import { urgencyLevels } from "../triage/types";
import type { UserRole } from "./permissions";
import {
  PHONE_MAX_LENGTH,
  hasLetter,
  hasLetterOrDigit,
  sanitizeDialNumber,
  stripUnsafeChars,
  validatePhilippinePhone,
} from "./phoneValidation";

export {
  PHONE_MAX_LENGTH,
  hasLetter,
  hasLetterOrDigit,
  sanitizeDialNumber,
  stripUnsafeChars,
  validatePhilippinePhone,
};

// ── Canonical Allowlists (mirrored in PostgreSQL CHECK constraints) ──────────

export const ARTICLE_CATEGORIES = [
  "Prevention",
  "First Aid",
  "Nutrition",
  "Vaccination",
  "Chronic Care",
  "Maternal Health",
] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

export const ARTICLE_STATUSES = ["Draft", "Published"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const CONTACT_TYPES = [
  "Hospital",
  "Health Center",
  "Emergency",
  "Government",
] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

export const CONTACT_STATUSES = ["Active", "Inactive"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const ALERT_PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
export type AlertPriority = (typeof ALERT_PRIORITIES)[number];

export const ALERT_STATUSES = ["Active", "Monitoring", "Resolved"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const STAFF_ROLES: readonly UserRole[] = [
  "health_staff",
  "super_admin",
] as const;

export const RED_FLAG_SEVERITIES = ["Critical", "High"] as const;
export type RedFlagSeverity = (typeof RED_FLAG_SEVERITIES)[number];

// ── Shared Field Length Limits ───────────────────────────────────────────────

export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const SEARCH_MAX_LENGTH = 120;

export const FIELD_LIMITS = {
  articleTitle: { min: 3, max: 160 },
  articleContent: { min: 20, max: 10000 },
  contactName: { min: 2, max: 100 },
  contactRole: { min: 2, max: 80 },
  contactFacility: { min: 2, max: 120 },
  contactLocation: { min: 2, max: 160 },
  alertTitle: { min: 3, max: 140 },
  alertDescription: { min: 10, max: 2000 },
  alertArea: { min: 2, max: 100 },
  alertSource: { min: 2, max: 100 },
  personName: { min: 2, max: 100 },
  disclaimer: { min: 20, max: 2000 },
  ageGroupLabel: { min: 2, max: 60 },
  ageGroupRange: { min: 2, max: 60 },
  userTypeLabel: { min: 2, max: 60 },
  userTypeDesc: { min: 2, max: 160 },
  redFlagSymptom: { min: 3, max: 160 },
  redFlagInstruction: { min: 10, max: 600 },
  clusterName: { min: 2, max: 80 },
  clusterDescription: { min: 2, max: 240 },
  questionPrompt: { min: 5, max: 240 },
  branchLabel: { min: 2, max: 80 },
  branchAction: { min: 5, max: 600 },
  resultTitle: { min: 3, max: 100 },
  resultDescription: { min: 5, max: 240 },
  resultTimeframe: { min: 2, max: 80 },
  resultFollowUp: { min: 2, max: 80 },
  resultDefaultAction: { min: 10, max: 800 },
  resultEscalationNote: { min: 5, max: 400 },
} as const;

// ── Shared Result Types & Accessibility Focus Helper ─────────────────────────

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

export type ValidationResult<T, K extends string = string> =
  | { ok: true; value: T; errors: FieldErrors<K> }
  | {
      ok: false;
      errors: FieldErrors<K>;
      firstErrorField: K;
      message: string;
    };

function fail<T, K extends string>(
  errors: FieldErrors<K>,
  order: readonly K[],
): ValidationResult<T, K> {
  const firstErrorField =
    order.find((k) => Boolean(errors[k])) ??
    (Object.keys(errors)[0] as K);
  const message =
    errors[firstErrorField] ?? "Please review the highlighted fields.";
  return { ok: false, errors, firstErrorField, message };
}

/**
 * Moves keyboard and screen-reader focus to the first invalid control after a
 * failed submit (per WCAG / Modern Web Guidance).
 */
export function focusFirstInvalidField<K extends string>(
  fieldIdMap: Partial<Record<K, string>>,
  firstErrorField: K | undefined,
): void {
  if (!firstErrorField || typeof document === "undefined") return;
  const id = fieldIdMap[firstErrorField];
  if (!id) return;
  const el = document.getElementById(id);
  if (el && typeof el.focus === "function") {
    el.focus();
  }
}

// ── Core Primitive Validators & Utilities ────────────────────────────────────

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// eslint-disable-next-line no-control-regex
const RAW_CONTROL_RE = /[\u0000-\u001F\u007F]/;

// Allows Unicode letters/combining marks, spaces, periods, hyphens, apostrophes,
// and parentheses (e.g., "Dr. Elena Santos (Demo)", "Ma. Peña-Cruz").
const PERSON_NAME_ALLOWED_RE = /^[\p{L}\p{M}\s.'\-()]+$/u;

export function validateUuid(raw: string): boolean {
  return UUID_RE.test(raw.trim());
}

/**
 * Generates a collision-safe positive integer ID for triage config entities
 * (replaces raw `Date.now()` which can collide within the same millisecond).
 */
export function nextNumericId(existingIds: readonly number[]): number {
  let max = 0;
  for (const id of existingIds) {
    if (Number.isSafeInteger(id) && id > max) {
      max = id;
    }
  }
  return max + 1;
}

/**
 * Generates a temporary staff password using CSPRNG bytes and a Fisher-Yates
 * shuffle so required character classes are not pinned to predictable indices.
 */
export function generateTempPassword(length = 14): string {
  const safeLength = Math.max(PASSWORD_MIN_LENGTH, Math.min(length, 32));
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(safeLength * 2);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < safeLength; i++) {
    chars.push(all[bytes[i] % all.length]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[safeLength + i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}

export function validateEmail(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = stripUnsafeChars(raw).trim().toLowerCase();
  if (!cleaned) {
    return { ok: false, error: "Please enter an email address." };
  }
  if (cleaned.length > EMAIL_MAX_LENGTH) {
    return {
      ok: false,
      error: `Email address must be ${EMAIL_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (/\s/.test(cleaned)) {
    return { ok: false, error: "Email address cannot contain spaces." };
  }

  const parts = cleaned.split("@");
  if (parts.length !== 2) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  const [local, domain] = parts;
  if (
    !local ||
    !domain ||
    local.length > 64 ||
    domain.length > 253 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    local.includes("..") ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    domain.includes("..") ||
    !domain.includes(".")
  ) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const domainLabels = domain.split(".");
  const tld = domainLabels[domainLabels.length - 1];
  if (
    tld.length < 2 ||
    !/^[a-z]{2,}$/.test(tld) ||
    domainLabels.some(
      (lbl) =>
        !lbl ||
        lbl.length > 63 ||
        lbl.startsWith("-") ||
        lbl.endsWith("-") ||
        !/^[a-z0-9-]+$/.test(lbl),
    )
  ) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  return { ok: true, value: cleaned };
}

export function validatePassword(
  raw: string,
  options?: {
    mode?: "login" | "new";
    label?: string;
    current?: string;
    confirm?: string;
  },
): { ok: true; value: string } | { ok: false; error: string; confirmError?: string } {
  const mode = options?.mode ?? "new";
  const label = options?.label ?? "Password";

  if (!raw) {
    return { ok: false, error: `Please enter ${label.toLowerCase()}.` };
  }
  if (raw.trim().length === 0) {
    return { ok: false, error: `${label} cannot be blank spaces.` };
  }
  if (RAW_CONTROL_RE.test(raw)) {
    return {
      ok: false,
      error: `${label} contains unsupported control characters.`,
    };
  }
  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      error: `${label} must be ${PASSWORD_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (mode === "new") {
    if (raw !== raw.trim()) {
      return {
        ok: false,
        error: `${label} cannot start or end with spaces.`,
      };
    }
    if (raw.length < PASSWORD_MIN_LENGTH) {
      return {
        ok: false,
        error: `${label} must be at least ${PASSWORD_MIN_LENGTH} characters.`,
      };
    }
    if (options?.current && raw === options.current) {
      return {
        ok: false,
        error: "New password must be different from your current password.",
      };
    }
    if (options?.confirm !== undefined && raw !== options.confirm) {
      return {
        ok: false,
        error: "Passwords do not match.",
        confirmError: "Passwords do not match.",
      };
    }
  }

  return { ok: true, value: raw };
}

export function validatePersonName(
  raw: string,
  label = "Full name",
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = stripUnsafeChars(raw).replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return { ok: false, error: `${label} is required.` };
  }
  if (cleaned.length < FIELD_LIMITS.personName.min) {
    return {
      ok: false,
      error: `${label} must be at least ${FIELD_LIMITS.personName.min} characters.`,
    };
  }
  if (cleaned.length > FIELD_LIMITS.personName.max) {
    return {
      ok: false,
      error: `${label} must be ${FIELD_LIMITS.personName.max} characters or fewer.`,
    };
  }
  if (!PERSON_NAME_ALLOWED_RE.test(cleaned)) {
    return {
      ok: false,
      error: `${label} may only include letters, spaces, periods, hyphens, and apostrophes.`,
    };
  }
  const letterCount = (cleaned.match(/\p{L}/gu) ?? []).length;
  if (letterCount < 2) {
    return {
      ok: false,
      error: `${label} must include at least 2 letters.`,
    };
  }
  return { ok: true, value: cleaned };
}

function validateRequiredText(
  raw: string,
  opts: {
    label: string;
    min: number;
    max: number;
    preserveNewlines?: boolean;
    requireLetter?: boolean;
  },
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = stripUnsafeChars(raw, {
    preserveNewlines: opts.preserveNewlines,
  }).trim();

  if (!cleaned) {
    return { ok: false, error: `${opts.label} is required.` };
  }
  if (cleaned.length < opts.min) {
    return {
      ok: false,
      error: `${opts.label} must be at least ${opts.min} characters.`,
    };
  }
  if (cleaned.length > opts.max) {
    return {
      ok: false,
      error: `${opts.label} must be ${opts.max.toLocaleString()} characters or fewer.`,
    };
  }
  if (opts.requireLetter ? !hasLetter(cleaned) : !hasLetterOrDigit(cleaned)) {
    return {
      ok: false,
      error: opts.requireLetter
        ? `${opts.label} must include letters, not only numbers or symbols.`
        : `${opts.label} must include readable text or numbers.`,
    };
  }
  return { ok: true, value: cleaned };
}

function validateOptionalText(
  raw: string,
  opts: {
    label: string;
    min: number;
    max: number;
    preserveNewlines?: boolean;
  },
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = stripUnsafeChars(raw, {
    preserveNewlines: opts.preserveNewlines,
  }).trim();
  if (!cleaned) {
    return { ok: true, value: "" };
  }
  if (cleaned.length < opts.min) {
    return {
      ok: false,
      error: `${opts.label} must be at least ${opts.min} characters if provided.`,
    };
  }
  if (cleaned.length > opts.max) {
    return {
      ok: false,
      error: `${opts.label} must be ${opts.max.toLocaleString()} characters or fewer.`,
    };
  }
  if (!hasLetterOrDigit(cleaned)) {
    return {
      ok: false,
      error: `${opts.label} must include readable text or numbers.`,
    };
  }
  return { ok: true, value: cleaned };
}

// ── Local Calendar Date Helpers (Fixes UTC+8 Off-By-One Bug) ─────────────────

/**
 * Formats a `Date` as local `YYYY-MM-DD` (avoids `toISOString()` UTC rollover
 * between 00:00 and 07:59 Philippine Standard Time).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const ALERT_DATE_MIN = "2020-01-01";

export function getAlertDateMax(now: Date = new Date()): string {
  const maxDate = new Date(
    now.getFullYear() + 1,
    now.getMonth(),
    now.getDate(),
  );
  return getLocalIsoDate(maxDate);
}

export function validateAlertDate(
  raw: string,
  now: Date = new Date(),
): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = stripUnsafeChars(raw).trim();
  if (!cleaned) {
    return { ok: false, error: "Advisory date is required." };
  }
  const match = ISO_DATE_RE.exec(cleaned);
  if (!match) {
    return { ok: false, error: "Enter a valid date (YYYY-MM-DD)." };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { ok: false, error: "Enter a valid calendar date." };
  }

  const maxIso = getAlertDateMax(now);
  if (cleaned < ALERT_DATE_MIN || cleaned > maxIso) {
    return {
      ok: false,
      error: `Date must be between ${ALERT_DATE_MIN} and ${maxIso}.`,
    };
  }

  return { ok: true, value: cleaned };
}

/**
 * Safely formats a `YYYY-MM-DD` or ISO timestamp string without UTC day shifts
 * or ever rendering `"Invalid Date"`.
 */
export function formatSafeDate(raw: string | null | undefined): string {
  if (!raw) return "Date unavailable";
  const trimmed = raw.trim();
  const isoDateMatch = ISO_DATE_RE.exec(trimmed);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const month = Number(isoDateMatch[2]);
    const day = Number(isoDateMatch[3]);
    const localDate = new Date(year, month - 1, day);
    if (
      localDate.getFullYear() === year &&
      localDate.getMonth() === month - 1 &&
      localDate.getDate() === day
    ) {
      return localDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    return "Date unavailable";
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return "Date unavailable";
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ── Domain Form Validators ───────────────────────────────────────────────────

export type LoginField = "email" | "password";
export function validateLoginForm(input: {
  email: string;
  password: string;
}): ValidationResult<{ email: string; password: string }, LoginField> {
  const errors: FieldErrors<LoginField> = {};

  const emailRes = validateEmail(input.email);
  if (!emailRes.ok) errors.email = emailRes.error;

  const pwRes = validatePassword(input.password, {
    mode: "login",
    label: "Password",
  });
  if (!pwRes.ok) errors.password = pwRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["email", "password"]);
  }

  return {
    ok: true,
    value: {
      email: (emailRes as { ok: true; value: string }).value,
      password: (pwRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type ArticleField = "title" | "content" | "category" | "status";
export interface ValidatedArticle {
  title: string;
  content: string;
  category: ArticleCategory;
  status: ArticleStatus;
}

export function validateArticleForm(input: {
  title: string;
  content: string;
  category: string;
  status: string;
}): ValidationResult<ValidatedArticle, ArticleField> {
  const errors: FieldErrors<ArticleField> = {};

  const titleRes = validateRequiredText(input.title, {
    label: "Article title",
    min: FIELD_LIMITS.articleTitle.min,
    max: FIELD_LIMITS.articleTitle.max,
    requireLetter: true,
  });
  if (!titleRes.ok) errors.title = titleRes.error;

  const contentRes = validateRequiredText(input.content, {
    label: "Article content",
    min: FIELD_LIMITS.articleContent.min,
    max: FIELD_LIMITS.articleContent.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!contentRes.ok) errors.content = contentRes.error;

  const normalizedCategory =
    input.category === "Chronic" ? "Chronic Care" : input.category.trim();
  if (!ARTICLE_CATEGORIES.includes(normalizedCategory as ArticleCategory)) {
    errors.category = "Select a valid article category.";
  }

  const normalizedStatus = input.status.trim();
  if (!ARTICLE_STATUSES.includes(normalizedStatus as ArticleStatus)) {
    errors.status = "Select a valid article status.";
  }

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["title", "content", "category", "status"]);
  }

  return {
    ok: true,
    value: {
      title: (titleRes as { ok: true; value: string }).value,
      content: (contentRes as { ok: true; value: string }).value,
      category: normalizedCategory as ArticleCategory,
      status: normalizedStatus as ArticleStatus,
    },
    errors: {},
  };
}

export type ContactField =
  | "name"
  | "role"
  | "phone"
  | "facility"
  | "location"
  | "type"
  | "status";

export interface ValidatedContact {
  name: string;
  role: string;
  phone: string;
  facility: string;
  location: string;
  type: ContactType;
  status: ContactStatus;
}

export function validateContactForm(input: {
  name: string;
  role: string;
  phone: string;
  facility: string;
  location: string;
  type: string;
  status: string;
}): ValidationResult<ValidatedContact, ContactField> {
  const errors: FieldErrors<ContactField> = {};

  const nameRes = validateRequiredText(input.name, {
    label: "Contact or facility name",
    min: FIELD_LIMITS.contactName.min,
    max: FIELD_LIMITS.contactName.max,
    requireLetter: true,
  });
  if (!nameRes.ok) errors.name = nameRes.error;

  const roleRes = validateOptionalText(input.role, {
    label: "Role",
    min: FIELD_LIMITS.contactRole.min,
    max: FIELD_LIMITS.contactRole.max,
  });
  if (!roleRes.ok) errors.role = roleRes.error;

  const phoneRes = validatePhilippinePhone(input.phone);
  if (!phoneRes.ok) errors.phone = phoneRes.error;

  const facilityRes = validateOptionalText(input.facility, {
    label: "Facility",
    min: FIELD_LIMITS.contactFacility.min,
    max: FIELD_LIMITS.contactFacility.max,
  });
  if (!facilityRes.ok) errors.facility = facilityRes.error;

  const locationRes = validateOptionalText(input.location, {
    label: "Location",
    min: FIELD_LIMITS.contactLocation.min,
    max: FIELD_LIMITS.contactLocation.max,
  });
  if (!locationRes.ok) errors.location = locationRes.error;

  const normalizedType = input.type.trim();
  if (!CONTACT_TYPES.includes(normalizedType as ContactType)) {
    errors.type = "Select a valid contact type.";
  }

  const normalizedStatus = input.status.trim();
  if (!CONTACT_STATUSES.includes(normalizedStatus as ContactStatus)) {
    errors.status = "Select a valid contact status.";
  }

  if (Object.keys(errors).length > 0) {
    return fail(errors, [
      "name",
      "role",
      "phone",
      "facility",
      "location",
      "type",
      "status",
    ]);
  }

  return {
    ok: true,
    value: {
      name: (nameRes as { ok: true; value: string }).value,
      role: (roleRes as { ok: true; value: string }).value,
      phone: (phoneRes as { ok: true; value: string }).value,
      facility: (facilityRes as { ok: true; value: string }).value,
      location: (locationRes as { ok: true; value: string }).value,
      type: normalizedType as ContactType,
      status: normalizedStatus as ContactStatus,
    },
    errors: {},
  };
}

export type AlertField =
  | "title"
  | "priority"
  | "status"
  | "description"
  | "area"
  | "source"
  | "date";

export interface ValidatedAlert {
  title: string;
  priority: AlertPriority;
  status: AlertStatus;
  description: string;
  area: string;
  source: string;
  date: string;
}

export function validateAlertForm(
  input: {
    title: string;
    priority: string;
    status: string;
    description: string;
    area: string;
    source: string;
    date: string;
  },
  now: Date = new Date(),
): ValidationResult<ValidatedAlert, AlertField> {
  const errors: FieldErrors<AlertField> = {};

  const titleRes = validateRequiredText(input.title, {
    label: "Alert title",
    min: FIELD_LIMITS.alertTitle.min,
    max: FIELD_LIMITS.alertTitle.max,
    requireLetter: true,
  });
  if (!titleRes.ok) errors.title = titleRes.error;

  const normalizedPriority = input.priority.trim();
  if (!ALERT_PRIORITIES.includes(normalizedPriority as AlertPriority)) {
    errors.priority = "Select a valid priority level.";
  }

  const normalizedStatus = input.status.trim();
  if (!ALERT_STATUSES.includes(normalizedStatus as AlertStatus)) {
    errors.status = "Select a valid alert status.";
  }

  const descRes = validateRequiredText(input.description, {
    label: "Description",
    min: FIELD_LIMITS.alertDescription.min,
    max: FIELD_LIMITS.alertDescription.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!descRes.ok) errors.description = descRes.error;

  const areaRes = validateRequiredText(input.area, {
    label: "Affected area",
    min: FIELD_LIMITS.alertArea.min,
    max: FIELD_LIMITS.alertArea.max,
  });
  if (!areaRes.ok) errors.area = areaRes.error;

  const sourceRes = validateRequiredText(input.source, {
    label: "Source",
    min: FIELD_LIMITS.alertSource.min,
    max: FIELD_LIMITS.alertSource.max,
  });
  if (!sourceRes.ok) errors.source = sourceRes.error;

  const dateRes = validateAlertDate(input.date, now);
  if (!dateRes.ok) errors.date = dateRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, [
      "title",
      "priority",
      "status",
      "description",
      "area",
      "source",
      "date",
    ]);
  }

  return {
    ok: true,
    value: {
      title: (titleRes as { ok: true; value: string }).value,
      priority: normalizedPriority as AlertPriority,
      status: normalizedStatus as AlertStatus,
      description: (descRes as { ok: true; value: string }).value,
      area: (areaRes as { ok: true; value: string }).value,
      source: (sourceRes as { ok: true; value: string }).value,
      date: (dateRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type StaffCreateField = "full_name" | "email" | "password" | "role";
export interface ValidatedStaffCreate {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
}

export function validateStaffCreateForm(input: {
  full_name: string;
  email: string;
  password: string;
  role: string;
}): ValidationResult<ValidatedStaffCreate, StaffCreateField> {
  const errors: FieldErrors<StaffCreateField> = {};

  const nameRes = validatePersonName(input.full_name, "Full name");
  if (!nameRes.ok) errors.full_name = nameRes.error;

  const emailRes = validateEmail(input.email);
  if (!emailRes.ok) errors.email = emailRes.error;

  const pwRes = validatePassword(input.password, {
    mode: "new",
    label: "Temporary password",
  });
  if (!pwRes.ok) errors.password = pwRes.error;

  if (!STAFF_ROLES.includes(input.role as UserRole)) {
    errors.role = "Select a valid staff role.";
  }

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["full_name", "email", "password", "role"]);
  }

  return {
    ok: true,
    value: {
      full_name: (nameRes as { ok: true; value: string }).value,
      email: (emailRes as { ok: true; value: string }).value,
      password: (pwRes as { ok: true; value: string }).value,
      role: input.role as UserRole,
    },
    errors: {},
  };
}

export type ProfileNameField = "full_name";
export function validateProfileNameForm(input: {
  full_name: string;
}): ValidationResult<{ full_name: string }, ProfileNameField> {
  const nameRes = validatePersonName(input.full_name, "Display name");
  if (!nameRes.ok) {
    return fail({ full_name: nameRes.error }, ["full_name"]);
  }
  return { ok: true, value: { full_name: nameRes.value }, errors: {} };
}

export type ResetPasswordField = "password";
export function validateResetPasswordForm(input: {
  password: string;
}): ValidationResult<{ password: string }, ResetPasswordField> {
  const pwRes = validatePassword(input.password, {
    mode: "new",
    label: "New password",
  });
  if (!pwRes.ok) {
    return fail({ password: pwRes.error }, ["password"]);
  }
  return { ok: true, value: { password: pwRes.value }, errors: {} };
}

export type ChangePasswordField = "current" | "newPw" | "confirm";
export function validateChangePasswordForm(input: {
  current: string;
  newPw: string;
  confirm: string;
}): ValidationResult<
  { current: string; newPw: string; confirm: string },
  ChangePasswordField
> {
  const errors: FieldErrors<ChangePasswordField> = {};

  const currentRes = validatePassword(input.current, {
    mode: "login",
    label: "Current password",
  });
  if (!currentRes.ok) errors.current = currentRes.error;

  const newRes = validatePassword(input.newPw, {
    mode: "new",
    label: "New password",
    current: input.current || undefined,
  });
  if (!newRes.ok) errors.newPw = newRes.error;

  if (!input.confirm) {
    errors.confirm = "Please confirm your new password.";
  } else if (input.newPw && input.newPw !== input.confirm) {
    errors.confirm = "Passwords do not match.";
  }

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["current", "newPw", "confirm"]);
  }

  return {
    ok: true,
    value: {
      current: input.current,
      newPw: input.newPw,
      confirm: input.confirm,
    },
    errors: {},
  };
}

// ── Triage Step Editor Validators ────────────────────────────────────────────

export type DisclaimerField = "disclaimer";
export function validateDisclaimerForm(
  raw: string,
): ValidationResult<{ disclaimer: string }, DisclaimerField> {
  const res = validateRequiredText(raw, {
    label: "Medical disclaimer",
    min: FIELD_LIMITS.disclaimer.min,
    max: FIELD_LIMITS.disclaimer.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!res.ok) return fail({ disclaimer: res.error }, ["disclaimer"]);
  return { ok: true, value: { disclaimer: res.value }, errors: {} };
}

export type AgeGroupField = "label" | "rangeDesc";
export function validateAgeGroupForm(
  input: { label: string; rangeDesc: string },
  existingLabels: readonly string[] = [],
): ValidationResult<{ label: string; rangeDesc: string }, AgeGroupField> {
  const errors: FieldErrors<AgeGroupField> = {};

  const labelRes = validateRequiredText(input.label, {
    label: "Group name",
    min: FIELD_LIMITS.ageGroupLabel.min,
    max: FIELD_LIMITS.ageGroupLabel.max,
    requireLetter: true,
  });
  if (!labelRes.ok) {
    errors.label = labelRes.error;
  } else if (
    existingLabels.some(
      (existing) =>
        existing.trim().toLowerCase() === labelRes.value.toLowerCase(),
    )
  ) {
    errors.label = "An age group with this name already exists.";
  }

  const rangeRes = validateRequiredText(input.rangeDesc, {
    label: "Age range description",
    min: FIELD_LIMITS.ageGroupRange.min,
    max: FIELD_LIMITS.ageGroupRange.max,
  });
  if (!rangeRes.ok) errors.rangeDesc = rangeRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["label", "rangeDesc"]);
  }

  return {
    ok: true,
    value: {
      label: (labelRes as { ok: true; value: string }).value,
      rangeDesc: (rangeRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type UserTypeField = "label" | "description";
export function validateUserTypeForm(
  input: { label: string; description: string },
  existingLabels: readonly string[] = [],
): ValidationResult<{ label: string; description: string }, UserTypeField> {
  const errors: FieldErrors<UserTypeField> = {};

  const labelRes = validateRequiredText(input.label, {
    label: "User type name",
    min: FIELD_LIMITS.userTypeLabel.min,
    max: FIELD_LIMITS.userTypeLabel.max,
    requireLetter: true,
  });
  if (!labelRes.ok) {
    errors.label = labelRes.error;
  } else if (
    existingLabels.some(
      (existing) =>
        existing.trim().toLowerCase() === labelRes.value.toLowerCase(),
    )
  ) {
    errors.label = "A user type with this name already exists.";
  }

  const descRes = validateOptionalText(input.description, {
    label: "Description",
    min: FIELD_LIMITS.userTypeDesc.min,
    max: FIELD_LIMITS.userTypeDesc.max,
  });
  if (!descRes.ok) errors.description = descRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["label", "description"]);
  }

  return {
    ok: true,
    value: {
      label: (labelRes as { ok: true; value: string }).value,
      description: (descRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type RedFlagField = "symptom" | "severity" | "instruction";
export function validateRedFlagForm(input: {
  symptom: string;
  severity: string;
  instruction: string;
}): ValidationResult<
  { symptom: string; severity: RedFlagSeverity; instruction: string },
  RedFlagField
> {
  const errors: FieldErrors<RedFlagField> = {};

  const symptomRes = validateRequiredText(input.symptom, {
    label: "Emergency symptom",
    min: FIELD_LIMITS.redFlagSymptom.min,
    max: FIELD_LIMITS.redFlagSymptom.max,
    requireLetter: true,
  });
  if (!symptomRes.ok) errors.symptom = symptomRes.error;

  if (!RED_FLAG_SEVERITIES.includes(input.severity as RedFlagSeverity)) {
    errors.severity = "Select Critical or High severity.";
  }

  const instRes = validateRequiredText(input.instruction, {
    label: "Immediate action instruction",
    min: FIELD_LIMITS.redFlagInstruction.min,
    max: FIELD_LIMITS.redFlagInstruction.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!instRes.ok) errors.instruction = instRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["symptom", "severity", "instruction"]);
  }

  return {
    ok: true,
    value: {
      symptom: (symptomRes as { ok: true; value: string }).value,
      severity: input.severity as RedFlagSeverity,
      instruction: (instRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type ClusterField = "name" | "description";
export function validateClusterForm(
  input: { name: string; description: string },
  existingNames: readonly string[] = [],
): ValidationResult<{ name: string; description: string }, ClusterField> {
  const errors: FieldErrors<ClusterField> = {};

  const nameRes = validateRequiredText(input.name, {
    label: "Category name",
    min: FIELD_LIMITS.clusterName.min,
    max: FIELD_LIMITS.clusterName.max,
    requireLetter: true,
  });
  if (!nameRes.ok) {
    errors.name = nameRes.error;
  } else if (
    existingNames.some(
      (existing) =>
        existing.trim().toLowerCase() === nameRes.value.toLowerCase(),
    )
  ) {
    errors.name = "A symptom category with this name already exists.";
  }

  const descRes = validateOptionalText(input.description, {
    label: "Description",
    min: FIELD_LIMITS.clusterDescription.min,
    max: FIELD_LIMITS.clusterDescription.max,
  });
  if (!descRes.ok) errors.description = descRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, ["name", "description"]);
  }

  return {
    ok: true,
    value: {
      name: (nameRes as { ok: true; value: string }).value,
      description: (descRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}

export type QuestionField =
  | "question"
  | "yesLabel"
  | "yesTarget"
  | "yesAction"
  | "noLabel"
  | "noTarget"
  | "noAction";

export function isValidTargetQuestionId(
  id: unknown,
  allowedIds: readonly number[],
): id is number {
  return (
    typeof id === "number" &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    allowedIds.includes(id)
  );
}

export function validateQuestionForm(
  input: {
    question: string;
    ageGroupIds: number[];
    yesBranch: BranchOutcome;
    noBranch: BranchOutcome;
  },
  otherQuestionIds: readonly number[],
): ValidationResult<
  {
    question: string;
    ageGroupIds: number[];
    yesBranch: BranchOutcome;
    noBranch: BranchOutcome;
  },
  QuestionField
> {
  const errors: FieldErrors<QuestionField> = {};

  const qRes = validateRequiredText(input.question, {
    label: "Question prompt",
    min: FIELD_LIMITS.questionPrompt.min,
    max: FIELD_LIMITS.questionPrompt.max,
    requireLetter: true,
  });
  if (!qRes.ok) errors.question = qRes.error;

  const validateBranch = (
    branch: BranchOutcome,
    prefix: "yes" | "no",
  ): BranchOutcome => {
    const labelKey: QuestionField = prefix === "yes" ? "yesLabel" : "noLabel";
    const targetKey: QuestionField =
      prefix === "yes" ? "yesTarget" : "noTarget";
    const actionKey: QuestionField =
      prefix === "yes" ? "yesAction" : "noAction";
    const side = prefix === "yes" ? "YES" : "NO";

    const labelRes = validateRequiredText(branch.label, {
      label: `${side} branch label`,
      min: FIELD_LIMITS.branchLabel.min,
      max: FIELD_LIMITS.branchLabel.max,
    });
    if (!labelRes.ok) errors[labelKey] = labelRes.error;

    let cleanTarget: BranchTarget = branch.target;
    let cleanUrgency: Urgency = branch.urgency;

    if (branch.target?.type === "question") {
      const targetId = branch.target.questionId;
      if (!isValidTargetQuestionId(targetId, otherQuestionIds)) {
        errors[targetKey] =
          otherQuestionIds.length === 0
            ? `Add another question to this category before linking the ${side} branch to a next question.`
            : `Select a valid next question for the ${side} branch.`;
      } else {
        cleanTarget = { type: "question", questionId: targetId };
      }
    } else {
      const targetUrgency = branch.target?.urgency ?? branch.urgency;
      if (!urgencyLevels.includes(targetUrgency)) {
        errors[targetKey] = `Select a valid urgency level for the ${side} branch.`;
      } else {
        cleanTarget = { type: "result", urgency: targetUrgency };
        cleanUrgency = targetUrgency;
      }
    }

    const actionRes =
      branch.target?.type === "result"
        ? validateRequiredText(branch.action, {
            label: `${side} branch action`,
            min: FIELD_LIMITS.branchAction.min,
            max: FIELD_LIMITS.branchAction.max,
            preserveNewlines: true,
            requireLetter: true,
          })
        : validateOptionalText(branch.action, {
            label: `${side} branch action`,
            min: 2,
            max: FIELD_LIMITS.branchAction.max,
            preserveNewlines: true,
          });
    if (!actionRes.ok) errors[actionKey] = actionRes.error;

    return {
      ...branch,
      label: labelRes.ok ? labelRes.value : branch.label,
      action: actionRes.ok ? actionRes.value : branch.action,
      urgency: cleanUrgency,
      target: cleanTarget,
    };
  };

  const cleanYes = validateBranch(input.yesBranch, "yes");
  const cleanNo = validateBranch(input.noBranch, "no");

  if (Object.keys(errors).length > 0) {
    return fail(errors, [
      "question",
      "yesLabel",
      "yesTarget",
      "yesAction",
      "noLabel",
      "noTarget",
      "noAction",
    ]);
  }

  return {
    ok: true,
    value: {
      question: (qRes as { ok: true; value: string }).value,
      ageGroupIds: input.ageGroupIds.filter(
        (id) => Number.isSafeInteger(id) && id > 0,
      ),
      yesBranch: cleanYes,
      noBranch: cleanNo,
    },
    errors: {},
  };
}

export type ResultConfigField =
  | "title"
  | "description"
  | "timeframe"
  | "followUp"
  | "defaultAction"
  | "escalationNote";

export interface ValidatedResultConfigFields {
  title: string;
  description: string;
  timeframe: string;
  followUp: string;
  defaultAction: string;
  escalationNote: string;
}

export function validateResultConfigForm(input: {
  title: string;
  description: string;
  timeframe: string;
  followUp: string;
  defaultAction: string;
  escalationNote: string;
}): ValidationResult<ValidatedResultConfigFields, ResultConfigField> {
  const errors: FieldErrors<ResultConfigField> = {};

  const titleRes = validateRequiredText(input.title, {
    label: "Title",
    min: FIELD_LIMITS.resultTitle.min,
    max: FIELD_LIMITS.resultTitle.max,
    requireLetter: true,
  });
  if (!titleRes.ok) errors.title = titleRes.error;

  const descRes = validateRequiredText(input.description, {
    label: "Description",
    min: FIELD_LIMITS.resultDescription.min,
    max: FIELD_LIMITS.resultDescription.max,
    requireLetter: true,
  });
  if (!descRes.ok) errors.description = descRes.error;

  const tfRes = validateOptionalText(input.timeframe, {
    label: "Response timeframe",
    min: FIELD_LIMITS.resultTimeframe.min,
    max: FIELD_LIMITS.resultTimeframe.max,
  });
  if (!tfRes.ok) errors.timeframe = tfRes.error;

  const fuRes = validateOptionalText(input.followUp, {
    label: "Follow-up schedule",
    min: FIELD_LIMITS.resultFollowUp.min,
    max: FIELD_LIMITS.resultFollowUp.max,
  });
  if (!fuRes.ok) errors.followUp = fuRes.error;

  const actionRes = validateRequiredText(input.defaultAction, {
    label: "Default action",
    min: FIELD_LIMITS.resultDefaultAction.min,
    max: FIELD_LIMITS.resultDefaultAction.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!actionRes.ok) errors.defaultAction = actionRes.error;

  const escRes = validateRequiredText(input.escalationNote, {
    label: "Escalation note",
    min: FIELD_LIMITS.resultEscalationNote.min,
    max: FIELD_LIMITS.resultEscalationNote.max,
    preserveNewlines: true,
    requireLetter: true,
  });
  if (!escRes.ok) errors.escalationNote = escRes.error;

  if (Object.keys(errors).length > 0) {
    return fail(errors, [
      "title",
      "description",
      "timeframe",
      "followUp",
      "defaultAction",
      "escalationNote",
    ]);
  }

  return {
    ok: true,
    value: {
      title: (titleRes as { ok: true; value: string }).value,
      description: (descRes as { ok: true; value: string }).value,
      timeframe: (tfRes as { ok: true; value: string }).value,
      followUp: (fuRes as { ok: true; value: string }).value,
      defaultAction: (actionRes as { ok: true; value: string }).value,
      escalationNote: (escRes as { ok: true; value: string }).value,
    },
    errors: {},
  };
}
