import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { HomeScreen } from "../../pages/resident/HomeScreen";
import { TriageFlow } from "../../pages/resident/TriageFlow";
import { EmergencyScreen } from "../../pages/resident/EmergencyScreen";
import { MobileArticles } from "../../pages/resident/MobileArticles";
import { MobileContacts } from "../../pages/resident/MobileContacts";
import { LanguageToggle } from "../shared/LanguageToggle";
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
import {
  Home,
  Activity,
  FileText,
  AlertTriangle,
  Wifi,
  WifiOff,
  Cross,
  CloudOff,
} from "lucide-react";

type MobileScreen = "home" | "triage" | "articles" | "contacts" | "emergency";

export function MobileLayout() {
  const [screen, setScreen] = useState<MobileScreen>("home");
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
  const navigate = useNavigate();
  const location = useLocation();
  const sandboxUnlocked = useSandboxUnlocked(location.search);

  // Refresh local IndexedDB cache when the resident returns to the app.
  useEffect(() => {
    const onSynced = () => setHasServerSync(Boolean(localStorage.getItem(LAST_SYNC_KEY)));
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

  const goToEmergency = () => setScreen("emergency");
  const goToContacts = () => setScreen("contacts");

  const renderScreen = () => {
    switch (screen) {
      case "home":
        return (
          <HomeScreen
            onStartTriage={() => setScreen("triage")}
            onArticles={() => setScreen("articles")}
            onContacts={goToContacts}
            onEmergency={goToEmergency}
            isOnline={isOnline}
          />
        );
      case "triage":
        return (
          <TriageFlow
            onBack={() => setScreen("home")}
            onEmergency={goToEmergency}
            onContacts={goToContacts}
          />
        );
      case "emergency":
        return (
          <EmergencyScreen
            onBack={() => setScreen("home")}
            onContacts={goToContacts}
          />
        );
      case "articles":
        return <MobileArticles onBack={() => setScreen("home")} />;
      case "contacts":
        return <MobileContacts onBack={() => setScreen("home")} />;
      default:
        return null;
    }
  };

  const showNav = screen !== "triage";

  const trustStatusText = simulatedOffline
    ? t.trustBar.simulatedUsingDexie
    : !isOnline
      ? t.trustBar.offlineUsingSaved
      : hasServerSync
        ? t.trustBar.syncedReady
        : t.trustBar.usingBundled;

  return (
    <div className="h-full flex flex-col overflow-hidden relative max-w-[480px] mx-auto bg-white">
      {/* Top Clinical Header */}
      <header className="no-print shrink-0 z-30 px-3.5 py-2.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2 min-h-[44px] min-w-0 cursor-pointer text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#0F766E] flex items-center justify-center shrink-0">
            <Cross className="w-4 h-4 text-white" strokeWidth={2.4} />
          </div>
          <div className="leading-tight min-w-0">
            <span className="font-bold text-sm tracking-wide text-[#0F172A] block truncate">
              TALA
            </span>
            <span className="text-[11px] text-[#64748B] block truncate">
              {t.common.appSubtitle}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <LanguageToggle />
          <div
            className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-mono ${
              isOnline
                ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]"
                : "bg-[#FFFBEB] border-[#FDE68A] text-[#D97706]"
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden min-[390px]:inline">
                  {t.common.online}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden min-[390px]:inline">
                  {simulatedOffline ? t.common.simOfflineShort : t.common.offline}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Calm Offline Trust & Interactive Recruiter Simulate-Offline Utility Strip */}
      <div className="no-print shrink-0 px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isOnline ? "bg-[#15803D]" : "bg-[#D97706]"
            }`}
            aria-hidden="true"
          />
          <span className="text-[11px] font-mono text-[#475569] truncate">
            {trustStatusText}
          </span>
          {pendingOutboxCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] font-mono text-[10px] shrink-0">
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
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-md border text-[11px] font-semibold transition-colors duration-150 cursor-pointer ${
              simulatedOffline
                ? "bg-[#FFFBEB] border-[#D97706] text-[#92400E]"
                : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#0F766E] hover:text-[#0F766E]"
            }`}
          >
            <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{t.trustBar.simulateOffline}</span>
          </button>
        )}
      </div>

      {/* Screen content */}
      <div className="flex-1 overflow-auto min-h-0 bg-white">
        {renderScreen()}
      </div>

      {/* 4-Tab Thumb-First Bottom Navigation (Home, Triage, Guides, Emergency) */}
      {showNav && (
        <nav
          aria-label="Primary resident navigation"
          className="no-print px-1.5 py-1 bg-white border-t border-[#E2E8F0] grid grid-cols-4 gap-1 shrink-0 z-30"
        >
          {[
            { id: "home" as MobileScreen, label: t.nav.home, icon: Home, danger: false },
            { id: "triage" as MobileScreen, label: t.nav.triage, icon: Activity, danger: false },
            { id: "articles" as MobileScreen, label: t.nav.guides, icon: FileText, danger: false },
            { id: "emergency" as MobileScreen, label: t.nav.emergency, icon: AlertTriangle, danger: true },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive =
              screen === tab.id ||
              (tab.id === "emergency" && screen === "contacts");
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScreen(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`min-h-[52px] flex flex-col items-center justify-center gap-1 px-1 py-1.5 rounded-lg transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? tab.danger
                      ? "bg-[#FEF2F2] text-[#DC2626] font-semibold"
                      : "bg-[#F8FAFC] text-[#0F766E] font-semibold"
                    : tab.danger
                      ? "text-[#DC2626]/80 hover:bg-[#FEF2F2]/60"
                      : "text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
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
