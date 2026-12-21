import { describe, it, expect } from "vitest";
import {
  FALLBACK_ALERTS,
  FALLBACK_ARTICLES,
  FALLBACK_CONTACTS,
  FALLBACK_TRIAGE_CONFIG,
} from "../fallbackSeed";
import { initialData } from "../../triage/initialData";
import { validateTriageConfig } from "../../triage/validation";

describe("Day-0 fallback seed & nationwide PH hotlines", () => {
  it("provides non-empty guides, all 8 verified nationwide PH hotlines, advisory, and triage config", () => {
    expect(FALLBACK_ARTICLES.length).toBeGreaterThanOrEqual(4);
    expect(FALLBACK_CONTACTS).toHaveLength(8);
    expect(FALLBACK_CONTACTS.every((c) => c.status === "Active")).toBe(true);

    const expectedPhones = [
      "911",
      "143",
      "(02) 8911-5061",
      "(02) 8651-7800",
      "(02) 8426-0219",
      "1553",
      "(02) 8527-8481",
      "(02) 8524-1078",
    ];
    for (const phone of expectedPhones) {
      expect(FALLBACK_CONTACTS.some((c) => c.phone === phone)).toBe(true);
    }

    expect(FALLBACK_ALERTS.length).toBeGreaterThanOrEqual(1);
    expect(FALLBACK_TRIAGE_CONFIG.data).toEqual(initialData);
  });

  it("default triage config passes clinical validation with zero errors or warnings", () => {
    const issues = validateTriageConfig(initialData);
    expect(issues).toHaveLength(0);
  });

  it("contains no unofficial LGU, CHO, or placeholder demo strings", () => {
    const serialized = JSON.stringify({
      FALLBACK_ARTICLES,
      FALLBACK_CONTACTS,
      FALLBACK_ALERTS,
      initialData,
    });
    expect(serialized).not.toMatch(
      /Malinta|Valenzuela|\bCHO\b|DOH-approved|8000-0100|8000-0200|\bDemo\b|Sample Advisory/i,
    );
    expect(initialData.disclaimer).not.toMatch(/BHWs only/i);
  });
});
