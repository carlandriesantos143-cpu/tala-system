import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import {
  fetchAndStore,
  LAST_SYNC_KEY,
  SYNCED_EVENT,
} from "../../services/syncService";
import { useOfflineStatus } from "../../hooks/useConnectivity";
import { useLanguage } from "../../context/LanguageContext";
import type { ResidentTranslations } from "../../constants/i18n";

function relativeTime(
  iso: string | null,
  fallbackLabel: string,
  syncCopy: ResidentTranslations["sync"],
): string {
  if (!iso) return fallbackLabel;
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return syncCopy.justNow;
  if (min < 60) return `${syncCopy.syncedPrefix} ${min}${syncCopy.minsAgoSuffix}`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${syncCopy.syncedPrefix} ${hrs}${syncCopy.hrsAgoSuffix}`;
  const days = Math.floor(hrs / 24);
  return `${syncCopy.syncedPrefix} ${days}${syncCopy.daysAgoSuffix}`;
}

export function SyncIndicator() {
  const [lastSync, setLastSync] = useState<string | null>(() =>
    localStorage.getItem(LAST_SYNC_KEY),
  );
  const { isOnline, simulatedOffline } = useOfflineStatus();
  const { t } = useLanguage();
  const [syncing, setSyncing] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const onSynced = () => setLastSync(localStorage.getItem(LAST_SYNC_KEY));
    const interval = setInterval(() => setTick((tick) => tick + 1), 60000);

    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => {
      window.removeEventListener(SYNCED_EVENT, onSynced);
      clearInterval(interval);
    };
  }, []);

  const handleRefresh = async () => {
    if (!isOnline || syncing) return;
    setSyncing(true);
    try {
      await fetchAndStore({ forceCheck: true });
      setLastSync(localStorage.getItem(LAST_SYNC_KEY));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <span className="flex items-center gap-1.5 text-xs font-mono text-[#64748B]">
        {!isOnline && (
          <WifiOff className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
        )}
        {isOnline
          ? relativeTime(lastSync, t.trustBar.usingBundled, t.sync)
          : simulatedOffline
            ? t.trustBar.simulatedUsingSaved
            : t.trustBar.offlineUsingSaved}
      </span>
      <button
        type="button"
        onClick={() => void handleRefresh()}
        disabled={!isOnline || syncing}
        aria-label={t.common.refresh}
        className="flex items-center justify-center gap-1.5 min-h-[48px] min-w-[48px] px-2.5 rounded-lg text-[#0F766E] hover:text-[#115E59] hover:bg-[#F8FAFC] disabled:text-[#64748B] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 text-xs font-semibold shrink-0"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
          aria-hidden="true"
        />
        <span>{syncing ? t.common.syncing : t.common.refresh}</span>
      </button>
    </div>
  );
}
