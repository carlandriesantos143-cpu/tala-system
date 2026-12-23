import { useState, useEffect } from "react";
import { useLocation } from "react-router";
import { toast } from "sonner";
import { HomeScreen } from "../../pages/resident/HomeScreen";
import { TriageFlow } from "../../pages/resident/TriageFlow";
import { EmergencyScreen } from "../../pages/resident/EmergencyScreen";
import { MobileArticles } from "../../pages/resident/MobileArticles";
import { MobileContacts } from "../../pages/resident/MobileContacts";
import { LanguageToggle } from "../shared/LanguageToggle";
import { TalaLogo } from "../TalaLogo";
import {
  LAST_SYNC_KEY,
  SYNCED_EVENT,
  syncIfEligible,
} from "../../services/syncService";
import {
  useOfflineStatus,
  useSandboxUnlocked,
} from "../../hooks/useConnectivity";
import { useLanguage } from "../../context/LanguageContext";
import { markResidentOnboarded } from "../../utils/onboardingGate";
import {
  Home,
  Activity,
  FileText,
  AlertTriangle,
  Wifi,
  WifiOff,
  CloudOff,
} from "lucide-react";

type MobileScreen = "home" | "triage" | "articles" | "contacts" | "emergency";

export function MobileLayout() {
  const [screen, setScreen] = useState<MobileScreen>("home");
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);
  const [hasServerSync, setHasServerSync] = useState<boolean>(() =>
    Boolean(localStorage.getItem(LAST_SYNC_KEY)),
  );
  const {
    isOnline,
    simulatedOffline,
    pendingOutboxCount,
    toggleSimulatedOffline,
  } = useOfflineStatus();
  const { t } = useLanguage();
  const location = useLocation();
  const sandboxUnlocked = useSandboxUnlocked(location.search);

  // Mark device onboarded so returning visits & standalone launches skip `/`
  useEffect(() => {
    markResidentOnboarded();
  }, []);

  // Refresh local IndexedDB cache when the resident returns to the app.
  useEffect(() => {
    const onSynced = () =>
      setHasServerSync(Boolean(localStorage.getItem(LAST_SYNC_KEY)));
    const refreshIfVisible = () => {
      if (document.visibilityState !== "visible") return;
      void syncIfEligible();
    };
    window.addEventListener(SYNCED_EVENT, onSynced);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.removeEventListener(SYNCED_EVENT, onSynced);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, []);

  const handleToggleSimOffline = async () => {
    const next = !simulatedOffline;
    const result = await toggleSimulatedOffline(next);
    if (next) {
      toast.info(t.trustBar.simEnabledToast);
    } else if (result.flushedCount > 0) {
      toast.success(
        `${t.trustBar.backOnlineSynced} (${result.flushedCount})`,
      );
    } else if (result.online) {
      toast.success(t.trustBar.backOnlineReconnected);
    }
  };

  const goHome = () => {
    setSelectedGuideId(null);
    setScreen("home");
  };
  const goToEmergency = () => setScreen("emergency");
  const goToContacts = () => setScreen("contacts");
  const goToGuides = (articleId?: string) => {
    setSelectedGuideId(articleId ?? null);
    setScreen("articles");
  };

  const renderScreen = () => {
    switch (screen) {
      case "home":
        return (
          <HomeScreen
            onStartTriage={() => setScreen("triage")}
            onArticles={() => goToGuides()}
            onOpenArticle={(articleId) => goToGuides(articleId)}
            onContacts={goToContacts}
            onEmergency={goToEmergency}
          />
        );
      case "triage":
        return (
          <TriageFlow
            onBack={goHome}
            onEmergency={goToEmergency}
            onContacts={goToContacts}
          />
        );
      case "emergency":
        return (
          <EmergencyScreen onBack={goHome} onContacts={goToContacts} />
        );
      case "articles":
        return (
          <MobileArticles
            onBack={goHome}
            initialArticleId={selectedGuideId}
            onClearInitialArticle={() => setSelectedGuideId(null)}
          />
        );
      case "contacts":
        return <MobileContacts onBack={goHome} />;
      default:
        return null;
    }
  };

  const showNav = screen !== "triage";

  const trustStatusText = simulatedOffline
    ? t.trustBar.simulatedUsingSaved
    : !isOnline
      ? t.trustBar.offlineUsingSaved
      : hasServerSync
        ? t.trustBar.syncedReady
        : t.trustBar.usingBundled;

  return (
    <div className="h-full flex flex-col overflow-hidden relative max-w-[480px] mx-auto bg-white">
      <a href="#main-content" className="skip-link">
        {t.common.skipToContent}
      </a>

      {/* Top Clinical Header */}
      <header className="no-print shrink-0 z-30 px-3.5 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goHome}
          aria-label="TALA Home"
          className="flex items-center min-h-[48px] min-w-[48px] cursor-pointer text-left rounded-lg"
        >
          <TalaLogo size="sm" subtitle={t.common.appSubtitle} />
        </button>

        <LanguageToggle />
      </header>

      {/* Single Consolidated Resident Connectivity & Offline Readiness Strip */}
      <div
        role="status"
        aria-live="polite"
        className={`no-print shrink-0 px-3.5 py-1.5 border-b flex items-center justify-between gap-2 ${
          isOnline
            ? "bg-[#F8FAFC] border-[#E2E8F0]"
            : "bg-[#FFFBEB] border-[#FDE68A]"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 py-1">
          {isOnline ? (
            <Wifi
              className="w-3.5 h-3.5 text-[#15803D] shrink-0"
              aria-hidden="true"
            />
          ) : (
            <WifiOff
              className="w-3.5 h-3.5 text-[#B45309] shrink-0"
              aria-hidden="true"
            />
          )}
          <span
            className={`text-xs font-mono truncate ${
              isOnline ? "text-[#475569]" : "text-[#92400E] font-medium"
            }`}
          >
            {trustStatusText}
          </span>
          {pendingOutboxCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] font-mono text-[10px] font-semibold shrink-0">
              {pendingOutboxCount} {t.trustBar.queuedSuffix}
            </span>
          )}
        </div>

        {sandboxUnlocked && (
          <button
            type="button"
            role="switch"
            aria-checked={simulatedOffline}
            onClick={() => void handleToggleSimOffline()}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[48px] min-w-[48px] -my-1 rounded-md border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
              simulatedOffline
                ? "bg-[#B45309] border-[#B45309] text-white"
                : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#0F766E] hover:text-[#0F766E]"
            }`}
          >
            <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {t.trustBar.simulateOffline}
            </span>
          </button>
        )}
      </div>

      {/* Main Resident Screen Canvas */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 overflow-auto min-h-0 bg-white scroll-pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]"
      >
        {renderScreen()}
      </main>

      {/* 4-Tab Thumb-First Bottom Navigation (Home, Triage, Guides, Emergency) */}
      {showNav && (
        <nav
          aria-label="Primary resident"
          className="no-print px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E2E8F0] grid grid-cols-4 gap-1 shrink-0 z-30"
        >
          {[
            {
              id: "home" as MobileScreen,
              label: t.nav.home,
              icon: Home,
              danger: false,
            },
            {
              id: "triage" as MobileScreen,
              label: t.nav.triage,
              icon: Activity,
              danger: false,
            },
            {
              id: "articles" as MobileScreen,
              label: t.nav.guides,
              icon: FileText,
              danger: false,
            },
            {
              id: "emergency" as MobileScreen,
              label: t.nav.emergency,
              icon: AlertTriangle,
              danger: true,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive =
              screen === tab.id ||
              (tab.id === "emergency" && screen === "contacts");
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "articles") setSelectedGuideId(null);
                  setScreen(tab.id);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`min-h-[52px] min-w-[48px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 rounded-lg transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? tab.danger
                      ? "bg-[#FEF2F2] text-[#B91C1C] font-semibold"
                      : "bg-[#F8FAFC] text-[#0F766E] font-semibold"
                    : tab.danger
                      ? "text-[#B91C1C] hover:bg-[#FEF2F2]/60"
                      : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                }`}
              >
                <Icon
                  className="w-5 h-5 shrink-0"
                  strokeWidth={isActive ? 2.25 : 1.9}
                  aria-hidden="true"
                />
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
