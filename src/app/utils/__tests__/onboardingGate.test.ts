import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ONBOARDED_STORAGE_KEY,
  isResidentOnboarded,
  markResidentOnboarded,
  shouldAutoRedirectToApp,
  shouldShowStaffPortalOnLanding,
} from "../onboardingGate";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("LandingPage onboarding & Staff Portal gating", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("localStorage", memoryStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hides Staff Portal link from normal residents and reveals it only in sandbox mode", () => {
    expect(shouldShowStaffPortalOnLanding(false)).toBe(false);
    expect(shouldShowStaffPortalOnLanding(true)).toBe(true);
  });

  it("keeps first-time browser visitors on LandingPage", () => {
    expect(
      shouldAutoRedirectToApp({
        search: "",
        standalone: false,
        onboarded: false,
        sandboxUnlocked: false,
      }),
    ).toBe(false);
  });

  it("auto-redirects standalone PWA launches straight to /app", () => {
    expect(
      shouldAutoRedirectToApp({
        search: "",
        standalone: true,
        onboarded: false,
        sandboxUnlocked: false,
      }),
    ).toBe(true);
  });

  it("auto-redirects returning onboarded residents straight to /app", () => {
    expect(isResidentOnboarded()).toBe(false);
    markResidentOnboarded();
    expect(memoryStorage.getItem(ONBOARDED_STORAGE_KEY)).toBe("1");
    expect(isResidentOnboarded()).toBe(true);

    expect(
      shouldAutoRedirectToApp({
        search: "",
        standalone: false,
        onboarded: isResidentOnboarded(),
        sandboxUnlocked: false,
      }),
    ).toBe(true);
  });

  it("bypasses auto-redirect when ?sandbox=1 or ?welcome=1 is present", () => {
    expect(
      shouldAutoRedirectToApp({
        search: "?sandbox=1",
        standalone: true,
        onboarded: true,
        sandboxUnlocked: false,
      }),
    ).toBe(false);

    expect(
      shouldAutoRedirectToApp({
        search: "",
        standalone: true,
        onboarded: true,
        sandboxUnlocked: true,
      }),
    ).toBe(false);

    expect(
      shouldAutoRedirectToApp({
        search: "?welcome=1",
        standalone: true,
        onboarded: true,
        sandboxUnlocked: false,
      }),
    ).toBe(false);
  });

  it("degrades safely when localStorage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      getItem() {
        throw new Error("Blocked");
      },
      setItem() {
        throw new Error("Blocked");
      },
    });
    expect(() => markResidentOnboarded()).not.toThrow();
    expect(isResidentOnboarded()).toBe(false);
  });
});
