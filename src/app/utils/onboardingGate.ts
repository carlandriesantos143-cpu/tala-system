export const ONBOARDED_STORAGE_KEY = "tala_onboarded";

/**
 * Detects whether the app is running as an installed standalone PWA
 * (Chrome/Android display-mode: standalone or iOS home-screen web app).
 */
export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    typeof navigator !== "undefined" &&
    "standalone" in navigator &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
}

/**
 * Reads the non-PII local flag indicating this device has already opened `/app`.
 */
export function isResidentOnboarded(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(ONBOARDED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Records that a resident has entered `/app` so future visits skip the welcome
 * splash screen and go straight to Triage, Guides, and Emergency Hotlines.
 */
export function markResidentOnboarded(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, "1");
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export interface LandingRedirectInput {
  search?: string;
  standalone: boolean;
  onboarded: boolean;
  sandboxUnlocked: boolean;
}

/**
 * Determines whether `/` should automatically redirect straight to `/app`.
 * Bypasses redirect when `?sandbox=1` (or an active sandbox session) or
 * `?welcome=1` is present so evaluators and users seeking the welcome screen
 * can still view `LandingPage`.
 */
export function shouldAutoRedirectToApp({
  search = "",
  standalone,
  onboarded,
  sandboxUnlocked,
}: LandingRedirectInput): boolean {
  const params = new URLSearchParams(search);
  if (params.get("welcome") === "1") return false;
  if (params.get("sandbox") === "1" || sandboxUnlocked) return false;
  return standalone || onboarded;
}

/**
 * Staff Portal link on the public Landing Page is strictly hidden from normal
 * residents and revealed ONLY when `?sandbox=1` unlocks evaluator mode.
 * Authorized staff can always navigate directly to `/login`.
 */
export function shouldShowStaffPortalOnLanding(
  sandboxUnlocked: boolean,
): boolean {
  return sandboxUnlocked;
}
