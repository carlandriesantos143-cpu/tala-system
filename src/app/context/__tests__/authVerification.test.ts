import { describe, it, expect } from "vitest";
import {
  classifyProfileVerification,
  resolveSessionAfterProfileCheck,
  CONNECTION_VERIFY_ERROR_MESSAGE,
  type BHWUser,
} from "../AuthContext";
import { DEACTIVATED_ACCOUNT_MESSAGE } from "../../utils/permissions";

const activeStaffUser: BHWUser = {
  id: "user-1",
  full_name: "Maria Reyes",
  email: "maria@tala.org",
  barangay: "Demo Community",
  role: "health_staff",
  is_active: true,
};

describe("AuthContext — offline tolerance vs genuine deactivation", () => {
  it("classifies an active valid staff row as active", () => {
    const outcome = classifyProfileVerification({
      data: {
        id: "user-1",
        full_name: "Maria Reyes",
        email: "maria@tala.org",
        barangay: "Demo Community",
        role: "health_staff",
        is_active: true,
      },
      error: null,
    });
    expect(outcome.status).toBe("active");
    if (outcome.status === "active") {
      expect(outcome.user.full_name).toBe("Maria Reyes");
      expect(outcome.user.role).toBe("health_staff");
    }
  });

  it("classifies is_active=false and RLS-filtered null rows as genuine deactivation", () => {
    const inactive = classifyProfileVerification({
      data: { id: "user-1", role: "health_staff", is_active: false },
      error: null,
    });
    expect(inactive).toEqual({
      status: "deactivated",
      error: DEACTIVATED_ACCOUNT_MESSAGE,
    });

    const rlsHidden = classifyProfileVerification({
      data: null,
      error: null,
    });
    expect(rlsHidden).toEqual({
      status: "deactivated",
      error: DEACTIVATED_ACCOUNT_MESSAGE,
    });
  });

  it("classifies network errors and timeouts as transient_error (never deactivated)", () => {
    const fetchErr = classifyProfileVerification({
      data: null,
      error: { message: "TypeError: Failed to fetch" },
    });
    expect(fetchErr).toEqual({
      status: "transient_error",
      error: CONNECTION_VERIFY_ERROR_MESSAGE,
    });

    const timeoutErr = classifyProfileVerification({
      data: null,
      error: null,
      thrownError: new Error("profile_timeout"),
    });
    expect(timeoutErr).toEqual({
      status: "transient_error",
      error: CONNECTION_VERIFY_ERROR_MESSAGE,
    });
  });

  it("preserves an existing verified session on transient/offline error during tab refocus", () => {
    const resolved = resolveSessionAfterProfileCheck({
      outcome: {
        status: "transient_error",
        error: CONNECTION_VERIFY_ERROR_MESSAGE,
      },
      currentUser: activeStaffUser,
      preserveOnTransientError: true,
    });
    expect(resolved.ok).toBe(true);
    expect(resolved.nextUser).toEqual(activeStaffUser);
    expect(resolved.shouldSignOut).toBe(false);
    expect(resolved.notice).toBeNull();
  });

  it("does NOT show deactivated message or sign out on transient error during fresh login", () => {
    const resolved = resolveSessionAfterProfileCheck({
      outcome: {
        status: "transient_error",
        error: CONNECTION_VERIFY_ERROR_MESSAGE,
      },
      currentUser: null,
      preserveOnTransientError: false,
    });
    expect(resolved.ok).toBe(false);
    expect(resolved.nextUser).toBeNull();
    expect(resolved.shouldSignOut).toBe(false);
    expect(resolved.notice).toBeNull();
    expect(resolved.error).toBe(CONNECTION_VERIFY_ERROR_MESSAGE);
  });

  it("immediately signs out and sets deactivation notice when account is genuinely deactivated", () => {
    const resolved = resolveSessionAfterProfileCheck({
      outcome: {
        status: "deactivated",
        error: DEACTIVATED_ACCOUNT_MESSAGE,
      },
      currentUser: activeStaffUser,
      preserveOnTransientError: true,
    });
    expect(resolved.ok).toBe(false);
    expect(resolved.nextUser).toBeNull();
    expect(resolved.shouldSignOut).toBe(true);
    expect(resolved.notice).toBe(DEACTIVATED_ACCOUNT_MESSAGE);
  });
});
