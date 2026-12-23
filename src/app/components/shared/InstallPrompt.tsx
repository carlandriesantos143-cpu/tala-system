import { useState, useEffect } from "react";
import { Download, X } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

const INSTALL_DISMISSED_KEY = "tala_install_dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

// Capture `beforeinstallprompt` even if it fires on `/` before HomeScreen mounts,
// while never intercepting it on staff routes or when already dismissed/installed.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(event: BeforeInstallPromptEvent | null) => void>();

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    "standalone" in navigator &&
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaStandalone || iosStandalone;
}

function isRestrictedRoute(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname;
  return path.startsWith("/admin") || path.startsWith("/login");
}

function isDismissedPersisted(): boolean {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event: Event) => {
    if (isStandaloneMode() || isRestrictedRoute() || isDismissedPersisted()) {
      return;
    }
    event.preventDefault();
    cachedDeferredPrompt = event as BeforeInstallPromptEvent;
    promptListeners.forEach((listener) => listener(cachedDeferredPrompt));
  });

  window.addEventListener("appinstalled", () => {
    cachedDeferredPrompt = null;
    promptListeners.forEach((listener) => listener(null));
  });
}

/**
 * Compact, non-blocking inline PWA install banner mounted strictly inside
 * Resident HomeScreen. Never renders as a floating overlay or on staff routes.
 */
export function InstallPrompt() {
  const { lang } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => cachedDeferredPrompt);
  const [dismissed, setDismissed] = useState<boolean>(() =>
    isDismissedPersisted(),
  );
  const [standalone, setStandalone] = useState<boolean>(() => isStandaloneMode());

  useEffect(() => {
    const onPromptChange = (next: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(next);
    };
    promptListeners.add(onPromptChange);

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)")
        : null;
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      setStandalone(e.matches);
    };
    mediaQuery?.addEventListener?.("change", onDisplayModeChange);

    return () => {
      promptListeners.delete(onPromptChange);
      mediaQuery?.removeEventListener?.("change", onDisplayModeChange);
    };
  }, []);

  if (standalone || dismissed || isRestrictedRoute() || !deferredPrompt) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    cachedDeferredPrompt = null;
    setDeferredPrompt(null);
    if (outcome === "dismissed") {
      handleDismiss();
    }
  };

  return (
    <section
      aria-label={lang === "fil" ? "I-install ang TALA app" : "Install TALA app"}
      className="no-print bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3 flex items-center gap-3"
    >
      <Download
        className="w-4 h-4 text-[#0F766E] shrink-0"
        aria-hidden="true"
      />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-[#0F172A] leading-snug">
          {lang === "fil" ? "I-install ang TALA" : "Install TALA offline"}
        </p>
        <p className="text-[11px] text-[#475569] leading-snug mt-0.5">
          {lang === "fil"
            ? "Idagdag sa home screen para sa agarang offline na gabay."
            : "Add to your home screen for instant offline access."}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="min-h-[48px] min-w-[48px] px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors duration-150 cursor-pointer shrink-0"
      >
        {lang === "fil" ? "I-install" : "Install"}
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={lang === "fil" ? "Isara ang paalala sa pag-install" : "Dismiss install banner"}
        title={lang === "fil" ? "Isara" : "Dismiss"}
        className="min-w-[48px] min-h-[48px] -mr-1.5 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0]/50 transition-colors duration-150 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </section>
  );
}
