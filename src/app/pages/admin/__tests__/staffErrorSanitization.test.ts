import { describe, it, expect } from "vitest";
import { toFriendlyStaffError } from "../UsersPage";

describe("toFriendlyStaffError", () => {
  it("converts raw Postgres duplicate-key constraint errors into a clean duplicate email message", () => {
    const raw =
      'duplicate key value violates unique constraint "bhw_users_pkey"';
    const friendly = toFriendlyStaffError(raw);
    expect(friendly).toBe("A staff account with this email already exists.");
    expect(friendly).not.toContain("bhw_users_pkey");
    expect(friendly).not.toContain("duplicate key");
  });

  it("handles Postgres error objects with code 23505 or JSON-encoded Edge payloads", () => {
    expect(
      toFriendlyStaffError({ code: "23505", message: "Key (id) already exists" }),
    ).toBe("A staff account with this email already exists.");

    expect(
      toFriendlyStaffError(
        JSON.stringify({
          error: 'duplicate key value violates unique constraint "bhw_users_email_key"',
        }),
      ),
    ).toBe("A staff account with this email already exists.");
  });

  it("maps Edge Function fetch failures into a clear service-unavailable message", () => {
    const msg = toFriendlyStaffError(
      new Error("Failed to send a request to the Edge Function"),
    );
    expect(msg.toLowerCase()).toContain("unavailable");
    expect(msg).not.toContain("Failed to send a request");
  });

  it("sanitizes generic raw SQL constraint or table violations", () => {
    const msg = toFriendlyStaffError(
      'new row for relation "bhw_users" violates check constraint "bhw_users_role_check"',
    );
    expect(msg).toBe("Unable to save changes right now. Please try again.");
    expect(msg).not.toContain("bhw_users");
    expect(msg).not.toContain("violates");
  });

  it("preserves clean user-facing domain messages from the Edge Function or triggers", () => {
    expect(
      toFriendlyStaffError({
        error: "A staff account with this email address already exists.",
      }),
    ).toBe("A staff account with this email address already exists.");

    expect(
      toFriendlyStaffError("Cannot demote or deactivate the last active Super Admin."),
    ).toBe("Cannot demote or deactivate the last active Super Admin.");
  });

  it("maps raw RLS / 42501 permission failures cleanly", () => {
    expect(
      toFriendlyStaffError({
        code: "42501",
        message: 'new row violates row-level security policy for table "bhw_users"',
      }),
    ).toBe("You do not have permission to perform this action.");
  });
});
