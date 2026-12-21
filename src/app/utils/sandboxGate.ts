export const SANDBOX_STORAGE_KEY = "tala_sandbox_unlocked";
export const DEMO_ROLE_STORAGE_KEY = "tala_demo_role";
export const SIMULATED_OFFLINE_KEY = "tala_simulated_offline";
export const SANDBOX_CHANGED_EVENT = "tala:sandbox-changed";
const SIMULATED_OFFLINE_EVENT = "tala:simulated-offline";

function dispatchSandboxChange(unlocked: boolean): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(SANDBOX_CHANGED_EVENT, { detail: { unlocked } }),
    );
  }
}

/**
 * Evaluates `?sandbox=1` / `?sandbox=0` query flags and persists tab-scoped
 * unlock state in `sessionStorage` so recruiters keep sandbox controls across
 * route transitions while standard visitors never see demo/dev tools.
 */
export function syncSandboxFromUrl(search?: string): boolean {
  const queryString =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";

  try {
    if (typeof sessionStorage === "undefined") {
      return false;
    }

    const params = new URLSearchParams(queryString);
    const flag = params.get("sandbox");
    const wasUnlocked = sessionStorage.getItem(SANDBOX_STORAGE_KEY) === "true";

    if (flag === "1") {
      if (!wasUnlocked) {
        sessionStorage.setItem(SANDBOX_STORAGE_KEY, "true");
        dispatchSandboxChange(true);
      }
      return true;
    }

    if (flag === "0") {
      const hadDemoRole = sessionStorage.getItem(DEMO_ROLE_STORAGE_KEY) !== null;
      const hadSimOffline =
        sessionStorage.getItem(SIMULATED_OFFLINE_KEY) !== null;

      sessionStorage.removeItem(SANDBOX_STORAGE_KEY);
      sessionStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
      sessionStorage.removeItem(SIMULATED_OFFLINE_KEY);

      if (hadSimOffline && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(SIMULATED_OFFLINE_EVENT, { detail: { enabled: false } }),
        );
      }
      if (wasUnlocked || hadDemoRole || hadSimOffline) {
        dispatchSandboxChange(false);
      }
      return false;
    }

    return wasUnlocked;
  } catch {
    return false;
  }
}

/**
 * Returns `true` ONLY when `?sandbox=1` unlocked this browser tab session.
 */
export function isSandboxUnlocked(search?: string): boolean {
  return syncSandboxFromUrl(search);
}
