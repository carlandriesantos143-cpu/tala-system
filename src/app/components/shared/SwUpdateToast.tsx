import { RefreshCw, X } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Prompt-driven service worker update banner powered by vite-plugin-pwa.
 * Appears only when a new app shell version is waiting to activate.
 */
export function SwUpdateToast() {
  const { t } = useLanguage();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error("[TALA SW] Registration error:", error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[110] w-[calc(100%-2rem)] max-w-md"
    >
      <div className="bg-white border border-[#E2E8F0] border-l-4 border-l-[#0F766E] rounded-lg px-4 py-3 flex items-center gap-3">
        <RefreshCw
          className="w-4 h-4 text-[#0F766E] shrink-0"
          aria-hidden="true"
        />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[#0F172A] leading-snug">
            {t.swUpdate.title}
          </p>
          <p className="text-xs text-[#475569] leading-snug">
            {t.swUpdate.body}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void updateServiceWorker(true);
          }}
          className="min-h-[48px] px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors duration-150 cursor-pointer shrink-0"
        >
          {t.swUpdate.refreshCta}
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label={t.swUpdate.dismissAria}
          title={t.swUpdate.dismissAria}
          className="min-w-[48px] min-h-[48px] -mr-2 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
