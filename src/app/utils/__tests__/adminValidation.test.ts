import { describe, it, expect } from "vitest";
import {
  formatSafeDate,
  generateTempPassword,
  getLocalIsoDate,
  nextNumericId,
  stripUnsafeChars,
  validateAgeGroupForm,
  validateAlertDate,
  validateAlertForm,
  validateArticleForm,
  validateChangePasswordForm,
  validateClusterForm,
  validateContactForm,
  validateDisclaimerForm,
  validateEmail,
  validateLoginForm,
  validatePassword,
  validatePersonName,
  validatePhilippinePhone,
  validateQuestionForm,
  validateRedFlagForm,
  validateResultConfigForm,
  validateStaffCreateForm,
  validateUuid,
} from "../adminValidation";

describe("stripUnsafeChars", () => {
  it("removes ASCII control characters and Unicode bidi overrides", () => {
    expect(stripUnsafeChars("Hello\u0000\u0007\u202EWorld\uFEFF")).toBe(
      "HelloWorld",
    );
    expect(
      stripUnsafeChars("Line 1\r\nLine 2\u0000", { preserveNewlines: true }),
    ).toBe("Line 1\nLine 2");
  });
});

describe("validatePhilippinePhone", () => {
  it("accepts all standard Philippine hotlines, landlines, and mobile numbers", () => {
    const validCases = [
      ["911", "911"],
      ["143", "143"],
      ["1553", "1553"],
      ["8888", "8888"],
      ["(02) 8651-7800", "0286517800"],
      ["02-8911-5061", "0289115061"],
      ["0917-123-4567", "09171234567"],
      ["+63 917 123 4567", "+639171234567"],
      ["+63 2 8651-7800", "+63286517800"],
    ] as const;

    for (const [input, expectedDial] of validCases) {
      const res = validatePhilippinePhone(input);
      expect(res.ok, `Expected "${input}" to be valid`).toBe(true);
      if (res.ok) {
        expect(res.dialNumber).toBe(expectedDial);
      }
    }
  });

  it("rejects letters, script payloads, punctuation-only, and malformed phone strings", () => {
    const invalidCases = [
      "",
      "   ",
      "abc",
      "---",
      "abc 911 <script>",
      "=911",
      "++911",
      "911+123",
      "(02 8651-7800",
      "() 8651-7800",
      "12",
      "12345",
      "0917-123-45", // truncated 9-digit PH mobile
      "+63 917 123", // truncated +639 mobile
      "+911", // + prefix not allowed on 3-digit hotline
      "0917-123-4567890123456789", // exceeds 24 chars
    ];

    for (const input of invalidCases) {
      const res = validatePhilippinePhone(input);
      expect(res.ok, `Expected "${input}" to be rejected`).toBe(false);
    }
  });
});

describe("validateEmail, validatePassword, validatePersonName, validateUuid", () => {
  it("normalizes and validates email addresses with max-length and dot rules", () => {
    const ok = validateEmail("  Staff.Nurse@TALA-Health.org ");
    expect(ok).toEqual({ ok: true, value: "staff.nurse@tala-health.org" });

    expect(validateEmail("").ok).toBe(false);
    expect(validateEmail("a..b@tala.org").ok).toBe(false);
    expect(validateEmail("staff@localhost").ok).toBe(false);
    expect(validateEmail("staff @tala.org").ok).toBe(false);
    expect(validateEmail(`${"a".repeat(245)}@tala.org`).ok).toBe(false);
  });

  it("rejects blank-space, leading/trailing-space, short, and overly long passwords", () => {
    expect(validatePassword("        ", { mode: "new" }).ok).toBe(false);
    expect(validatePassword("        ", { mode: "login" }).ok).toBe(false);
    expect(validatePassword(" Password1", { mode: "new" }).ok).toBe(false);
    expect(validatePassword("Password1 ", { mode: "new" }).ok).toBe(false);
    expect(validatePassword("Short7!", { mode: "new" }).ok).toBe(false);
    expect(validatePassword("A".repeat(129), { mode: "new" }).ok).toBe(false);
    expect(validatePassword("SafePass123!", { mode: "new" }).ok).toBe(true);
  });

  it("validates change-password mismatch and reuse against current password", () => {
    const same = validateChangePasswordForm({
      current: "OldPass123!",
      newPw: "OldPass123!",
      confirm: "OldPass123!",
    });
    expect(same.ok).toBe(false);
    if (!same.ok) expect(same.errors.newPw).toMatch(/different/i);

    const mismatch = validateChangePasswordForm({
      current: "OldPass123!",
      newPw: "NewPass123!",
      confirm: "Different123!",
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.errors.confirm).toMatch(/do not match/i);
  });

  it("accepts realistic clinical names and rejects numeric/punctuation junk", () => {
    expect(validatePersonName("Dr. Elena Santos (Demo)").ok).toBe(true);
    expect(validatePersonName("Ma. Peña-Cruz").ok).toBe(true);
    expect(validatePersonName("12345").ok).toBe(false);
    expect(validatePersonName("!!!").ok).toBe(false);
    expect(validatePersonName("A").ok).toBe(false);
    expect(validatePersonName("X".repeat(101)).ok).toBe(false);
  });

  it("validates UUIDv4 strings and rejects malformed IDs", () => {
    expect(validateUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(validateUuid("not-a-uuid")).toBe(false);
    expect(validateUuid("")).toBe(false);
  });

  it("generates collision-safe numeric IDs and shuffled temporary passwords", () => {
    expect(nextNumericId([])).toBe(1);
    expect(nextNumericId([1, 2, 10, -5, Number.NaN])).toBe(11);

    const generated = generateTempPassword(14);
    expect(generated).toHaveLength(14);
    expect(validatePassword(generated, { mode: "new" }).ok).toBe(true);
    expect(/[A-Z]/.test(generated)).toBe(true);
    expect(/[a-z]/.test(generated)).toBe(true);
    expect(/[0-9]/.test(generated)).toBe(true);
    expect(/[!@#$%&*]/.test(generated)).toBe(true);
  });
});

describe("local alert dates (UTC+8 safe) and domain form validators", () => {
  it("formats local calendar date without UTC off-by-one rollover and guards Invalid Date", () => {
    // 00:30 local time (in UTC+8 this is 16:30 UTC of the previous day)
    const earlyMorningLocal = new Date(2026, 11, 23, 0, 30, 0);
    expect(getLocalIsoDate(earlyMorningLocal)).toBe("2026-12-23");

    expect(validateAlertDate("2026-12-23", earlyMorningLocal).ok).toBe(true);
    expect(validateAlertDate("2026-02-30", earlyMorningLocal).ok).toBe(false);
    expect(validateAlertDate("2019-12-31", earlyMorningLocal).ok).toBe(false);
    expect(validateAlertDate("2028-01-01", earlyMorningLocal).ok).toBe(false);

    expect(formatSafeDate("not-a-date")).toBe("Date unavailable");
    expect(formatSafeDate("2026-12-23")).toContain("2026");
  });

  it("allows optional role/facility/location on Contacts while requiring valid name & PH phone", () => {
    const hotlineOnly = validateContactForm({
      name: "  National Emergency Hotline ",
      role: "   ",
      phone: " 911 ",
      facility: "",
      location: "",
      type: "Emergency",
      status: "Active",
    });
    expect(hotlineOnly.ok).toBe(true);
    if (hotlineOnly.ok) {
      expect(hotlineOnly.value.name).toBe("National Emergency Hotline");
      expect(hotlineOnly.value.phone).toBe("911");
      expect(hotlineOnly.value.role).toBe("");
      expect(hotlineOnly.value.facility).toBe("");
      expect(hotlineOnly.value.location).toBe("");
    }

    const badOptional = validateContactForm({
      name: "National Emergency Hotline",
      role: "!",
      phone: "abc 911 <script>",
      facility: "x",
      location: "",
      type: "Emergency",
      status: "Active",
    });
    expect(badOptional.ok).toBe(false);
    if (!badOptional.ok) {
      expect(badOptional.errors.role).toBeTruthy();
      expect(badOptional.errors.phone).toBeTruthy();
      expect(badOptional.errors.facility).toBeTruthy();
    }
  });

  it("requires area, source, and valid local date on Alerts", () => {
    const missing = validateAlertForm({
      title: "Flood Safety Advisory",
      priority: "High",
      status: "Active",
      description: "Avoid wading in floodwaters during heavy rainfall.",
      area: "   ",
      source: "",
      date: "2026-12-23",
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.errors.area).toBeTruthy();
      expect(missing.errors.source).toBeTruthy();
    }
  });

  it("validates Articles, Login, and Staff creation forms cleanly", () => {
    const legacyArticle = validateArticleForm({
      title: "  Managing High Blood Pressure ",
      content: "  Monitor blood pressure regularly and follow prescribed care. ",
      category: "Chronic",
      status: "Published",
    });
    expect(legacyArticle.ok).toBe(true);
    if (legacyArticle.ok) {
      expect(legacyArticle.value.category).toBe("Chronic Care");
    }

    expect(
      validateLoginForm({ email: "bad-email", password: "   " }).ok,
    ).toBe(false);

    expect(
      validateStaffCreateForm({
        full_name: "Nurse Clara Mendoza",
        email: "clara@tala-health.org",
        password: "        ",
        role: "health_staff",
      }).ok,
    ).toBe(false);
  });

  it("validates Triage step editors and blocks dangling questionId: 0 coercion", () => {
    expect(validateDisclaimerForm("   ").ok).toBe(false);
    expect(validateDisclaimerForm("Too short").ok).toBe(false);

    expect(
      validateAgeGroupForm(
        { label: "Adult", rangeDesc: "18 - 59 years" },
        ["adult"],
      ).ok,
    ).toBe(false);

    expect(
      validateRedFlagForm({
        symptom: "Severe bleeding",
        severity: "Critical",
        instruction: "   ",
      }).ok,
    ).toBe(false);

    expect(
      validateClusterForm({ name: "Fever", description: "" }, ["fever"]).ok,
    ).toBe(false);

    const badQuestion = validateQuestionForm(
      {
        question: "Temperature above 39°C?",
        ageGroupIds: [],
        yesBranch: {
          label: "High Fever",
          urgency: "Urgent",
          action: "Seek same-day medical evaluation.",
          target: { type: "question", questionId: 0 },
        },
        noBranch: {
          label: "Mild Fever",
          urgency: "Non-Urgent",
          action: "",
          target: { type: "result", urgency: "Non-Urgent" },
        },
      },
      [102],
    );
    expect(badQuestion.ok).toBe(false);
    if (!badQuestion.ok) {
      expect(badQuestion.errors.yesTarget).toBeTruthy();
      expect(badQuestion.errors.noAction).toBeTruthy();
    }

    const blankResult = validateResultConfigForm({
      title: "",
      description: "Desc",
      timeframe: "",
      followUp: "",
      defaultAction: "",
      escalationNote: "",
    });
    expect(blankResult.ok).toBe(false);
  });
});
