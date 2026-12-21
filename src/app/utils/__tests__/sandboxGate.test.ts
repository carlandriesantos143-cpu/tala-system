import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  DEMO_ROLE_STORAGE_KEY,
  SANDBOX_STORAGE_KEY,
  SIMULATED_OFFLINE_KEY,
  isSandboxUnlocked,
  syncSandboxFromUrl,
} from "../sandboxGate";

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

describe("sandboxGate (?sandbox=1 / ?sandbox=0)", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("sessionStorage", memoryStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays locked by default when no sandbox param or session key is present", () => {
    expect(isSandboxUnlocked("")).toBe(false);
    expect(memoryStorage.getItem(SANDBOX_STORAGE_KEY)).toBeNull();
  });

  it("unlocks on ?sandbox=1 and persists across subsequent route navigations", () => {
    expect(syncSandboxFromUrl("?sandbox=1")).toBe(true);
    expect(memoryStorage.getItem(SANDBOX_STORAGE_KEY)).toBe("true");
    // Subsequent routes without query params stay unlocked in the same tab.
    expect(isSandboxUnlocked("")).toBe(true);
    expect(isSandboxUnlocked("?tab=guides")).toBe(true);
  });

  it("clears sandbox, demo role, and simulated offline keys on ?sandbox=0", () => {
    syncSandboxFromUrl("?sandbox=1");
    memoryStorage.setItem(DEMO_ROLE_STORAGE_KEY, "super_admin");
    memoryStorage.setItem(SIMULATED_OFFLINE_KEY, "1");

    expect(isSandboxUnlocked("?sandbox=0")).toBe(false);
    expect(memoryStorage.getItem(SANDBOX_STORAGE_KEY)).toBeNull();
    expect(memoryStorage.getItem(DEMO_ROLE_STORAGE_KEY)).toBeNull();
    expect(memoryStorage.getItem(SIMULATED_OFFLINE_KEY)).toBeNull();
    expect(isSandboxUnlocked("")).toBe(false);
  });

  it("ignores unrecognized sandbox query values and remains locked", () => {
    expect(isSandboxUnlocked("?sandbox=true")).toBe(false);
    expect(isSandboxUnlocked("?sandbox=2")).toBe(false);
    expect(memoryStorage.getItem(SANDBOX_STORAGE_KEY)).toBeNull();
  });

  it("fails closed when sessionStorage throws", () => {
    vi.stubGlobal("sessionStorage", {
      getItem() {
        throw new Error("Storage blocked");
      },
      setItem() {
        throw new Error("Storage blocked");
      },
      removeItem() {
        throw new Error("Storage blocked");
      },
    });

    expect(isSandboxUnlocked("?sandbox=1")).toBe(false);
    expect(isSandboxUnlocked("")).toBe(false);
  });
});
