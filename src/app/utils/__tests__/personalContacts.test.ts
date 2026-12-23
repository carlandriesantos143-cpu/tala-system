import { describe, it, expect } from "vitest";
import {
  PERSONAL_CONTACT_LABELS,
  removePersonalContactWithUndo,
  sanitizeDialNumber,
  validatePersonalContactInput,
  type PersonalContactRecord,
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

  it("deletes a personal contact and supports idempotent Undo restore", async () => {
    const records: PersonalContactRecord[] = [
      {
        id: 42,
        name: "Ate Maria (ICE)",
        phone: "0917 555 0101",
        label: "Family / ICE",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ];
    let nextId = 43;
    const store = {
      async delete(id: number) {
        const idx = records.findIndex((r) => r.id === id);
        if (idx >= 0) records.splice(idx, 1);
      },
      async add(record: Omit<PersonalContactRecord, "id">) {
        records.push({ id: nextId++, ...record });
      },
    };

    const outcome = await removePersonalContactWithUndo(store, records[0]);
    expect(outcome.deleted).toBe(true);
    expect(records).toHaveLength(0);

    // First undo restores the exact contact snapshot
    expect(await outcome.restore()).toBe(true);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      name: "Ate Maria (ICE)",
      phone: "0917 555 0101",
      label: "Family / ICE",
      createdAt: "2026-12-22T08:00:00.000Z",
    });

    // Repeated undo click is idempotent (no duplicate entries)
    expect(await outcome.restore()).toBe(false);
    expect(records).toHaveLength(1);
  });

  it("no-ops safely when attempting to remove a contact without an id", async () => {
    let deleteCalled = false;
    const store = {
      async delete() {
        deleteCalled = true;
      },
      async add() {},
    };
    const outcome = await removePersonalContactWithUndo(store, {
      name: "Unsaved",
      phone: "911",
      label: "Hospital",
      createdAt: "2026-12-22T08:00:00.000Z",
    });
    expect(outcome.deleted).toBe(false);
    expect(deleteCalled).toBe(false);
    expect(await outcome.restore()).toBe(false);
  });
});
