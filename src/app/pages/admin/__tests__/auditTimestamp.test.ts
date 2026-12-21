import { describe, it, expect } from "vitest";
import { formatAuditTimestamp } from "../AuditLogsPage";

describe("formatAuditTimestamp (consistent local date + time)", () => {
  it("formats both date and time using local timezone getters (no UTC/local date split)", () => {
    // Pick a UTC timestamp that crosses midnight in UTC+8 (2026-12-21T16:30:45Z -> 2026-12-22 00:30:45 in UTC+8)
    const iso = "2026-12-21T16:30:45.000Z";
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    const expected = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    expect(formatAuditTimestamp(iso)).toBe(expected);
  });

  it("zero-pads single-digit months, days, hours, minutes, and seconds", () => {
    const localDate = new Date(2026, 0, 5, 3, 7, 9); // Jan 5, 2026 03:07:09 local
    expect(formatAuditTimestamp(localDate.toISOString())).toBe(
      "2026-01-05 03:07:09",
    );
  });

  it("returns raw string when given an invalid timestamp", () => {
    expect(formatAuditTimestamp("not-a-date")).toBe("not-a-date");
  });
});
