import { useState, useEffect } from "react";
import { WifiOff, X } from "lucide-react";
import { useOfflineStatus } from "../../hooks/useConnectivity";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Non-occluding top offline status banner rendered on non-resident routes
 * (`/`, `/login`, `/admin`). Suppressed on `/app` where MobileLayout renders
 * the single consolidated resident offline strip.
 */
export function OfflineBadge() {
  const { isOnline, simulatedOffline, pendingOutboxCount } = useOfflineStatus();
  const { t } = useLanguage();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [isOnline, simulatedOffline]);

  if (isOnline || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print w-full shrink-0 bg-[#FFFBEB] border-b border-[#FDE68A] text-[#0F172A] px-3.5 py-1.5 z-[60]"
    >
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <WifiOff
            className="w-4 h-4 text-[#B45309] shrink-0"
            aria-hidden="true"
          />
          <p className="text-xs text-[#92400E] leading-snug truncate">
            <strong className="font-semibold text-[#0F172A]">
              {simulatedOffline
                ? t.offlineBadge.simulatedTitle
                : t.offlineBadge.offlineTitle}
            </strong>
            {pendingOutboxCount > 0 && (
              <span className="ml-2 font-mono text-[11px] font-semibold text-[#92400E]">
                · {pendingOutboxCount} {t.offlineBadge.queuedLabel}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="min-w-[48px] min-h-[48px] -my-2 -mr-2 flex items-center justify-center rounded-md text-[#92400E] hover:text-[#0F172A] hover:bg-[#FEF3C7] transition-colors duration-150 shrink-0 cursor-pointer"
          aria-label={t.offlineBadge.dismiss}
          title={t.offlineBadge.dismiss}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
