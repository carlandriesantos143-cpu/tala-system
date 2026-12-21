import { describe, it, expect } from "vitest";
import {
  FALLBACK_ALERTS,
  FALLBACK_ARTICLES,
  FALLBACK_CONTACTS,
  FALLBACK_TRIAGE_CONFIG,
} from "../fallbackSeed";
import { initialData } from "../../triage/initialData";
import { validateTriageConfig } from "../../triage/validation";

describe("Day-0 fallback seed & civic-tech scope", () => {
  it("provides non-empty guides, hotlines, sample advisory, and triage config", () => {
    expect(FALLBACK_ARTICLES.length).toBeGreaterThanOrEqual(3);
    expect(FALLBACK_CONTACTS.some((c) => c.phone === "911")).toBe(true);
    expect(FALLBACK_CONTACTS.some((c) => c.phone === "143")).toBe(true);
    expect(FALLBACK_ALERTS.length).toBeGreaterThanOrEqual(1);
    expect(FALLBACK_TRIAGE_CONFIG.data).toEqual(initialData);
  });

  it("default triage config passes clinical validation with zero errors or warnings", () => {
    const issues = validateTriageConfig(initialData);
    expect(issues).toHaveLength(0);
  });

  it("contains no unofficial LGU or CHO impersonation strings", () => {
    const serialized = JSON.stringify({
      FALLBACK_ARTICLES,
      FALLBACK_CONTACTS,
      FALLBACK_ALERTS,
      initialData,
    });
    expect(serialized).not.toMatch(/Malinta|Valenzuela|\bCHO\b|DOH-approved/i);
    expect(initialData.disclaimer).not.toMatch(/BHWs only/i);
  });
});
