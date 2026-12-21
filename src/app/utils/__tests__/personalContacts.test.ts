import { describe, it, expect } from "vitest";
import {
  PERSONAL_CONTACT_LABELS,
  sanitizeDialNumber,
  validatePersonalContactInput,
} from "../personalContacts";

describe("personalContacts validation & dialing helpers", () => {
  it("sanitizes formatted Philippine phone numbers while preserving leading plus", () => {
    expect(sanitizeDialNumber("911")).toBe("911");
    expect(sanitizeDialNumber("1553")).toBe("1553");
    expect(sanitizeDialNumber("(02) 8524-1078")).toBe("0285241078");
    expect(sanitizeDialNumber(" +63 917-123-4567 ")).toBe("+639171234567");
  });

  it("accepts valid contacts across all supported local categories", () => {
    for (const label of PERSONAL_CONTACT_LABELS) {
      const result = validatePersonalContactInput(
        "  Nearest Clinic  ",
        " 0917 555 0199 ",
        label,
      );
      expect(result.valid).toBe(true);
      expect(result.cleaned).toEqual({
        name: "Nearest Clinic",
        phone: "0917 555 0199",
        label,
      });
    }
  });

  it("rejects empty, too-short, or overly long contact names", () => {
    expect(
      validatePersonalContactInput(" ", "09171234567", "Health Center").valid,
    ).toBe(false);
    expect(
      validatePersonalContactInput("A", "09171234567", "Health Center").valid,
    ).toBe(false);
    expect(
      validatePersonalContactInput("X".repeat(81), "09171234567", "Hospital")
        .valid,
    ).toBe(false);
  });

  it("rejects phone numbers with too few or too many digits", () => {
    expect(
      validatePersonalContactInput("Family ICE", "12", "Family / ICE").valid,
    ).toBe(false);
    expect(
      validatePersonalContactInput(
        "Family ICE",
        "1234567890123456",
        "Family / ICE",
      ).valid,
    ).toBe(false);
    expect(
      validatePersonalContactInput("Family ICE", "abc-def", "Family / ICE")
        .valid,
    ).toBe(false);
  });

  it("rejects unknown categories outside PERSONAL_CONTACT_LABELS", () => {
    const result = validatePersonalContactInput(
      "Barangay Desk",
      "09171234567",
      "Other",
    );
    expect(result.valid).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
