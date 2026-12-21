import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import {
  fetchAndStore,
  LAST_SYNC_KEY,
  SYNCED_EVENT,
} from "../../services/syncService";
import { useOfflineStatus } from "../../hooks/useConnectivity";
import { useLanguage } from "../../context/LanguageContext";

function relativeTime(iso: string | null, fallbackLabel: string): string {
  if (!iso) return fallbackLabel;
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "Synced just now";
  if (min < 60) return `Synced ${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `Synced ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Synced ${days}d ago`;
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
    const interval = setInterval(() => setTick((t) => t + 1), 60000);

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
      <span className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B]">
        {!isOnline && (
          <WifiOff className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
        )}
        {isOnline
          ? relativeTime(lastSync, t.trustBar.usingBundled)
          : simulatedOffline
            ? t.trustBar.simulatedUsingDexie
            : t.trustBar.offlineUsingSaved}
      </span>
      <button
        type="button"
        onClick={handleRefresh}
        disabled={!isOnline || syncing}
        aria-label={t.common.refresh}
        className="flex items-center gap-1 min-h-[40px] px-2 rounded-md text-[#0F766E] hover:text-[#115E59] disabled:text-[#94A3B8] disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 text-xs font-semibold"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
        {syncing ? t.common.syncing : t.common.refresh}
      </button>
    </div>
  );
}
