import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, ShieldCheck, WifiOff, CloudOff } from "lucide-react";
import { toast } from "sonner";
import { MedicalDisclaimer } from "../components/shared/MedicalDisclaimer";
import { LanguageToggle } from "../components/shared/LanguageToggle";
import { TalaLogo } from "../components/TalaLogo";
import { useLanguage } from "../context/LanguageContext";
import {
  useOfflineStatus,
  useSandboxUnlocked,
} from "../hooks/useConnectivity";
import {
  isResidentOnboarded,
  isStandaloneDisplayMode,
  markResidentOnboarded,
  shouldAutoRedirectToApp,
  shouldShowStaffPortalOnLanding,
} from "../utils/onboardingGate";

export function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const sandboxUnlocked = useSandboxUnlocked(location.search);
  const { simulatedOffline, pendingOutboxCount, toggleSimulatedOffline } =
    useOfflineStatus();

  const shouldRedirect = shouldAutoRedirectToApp({
    search: location.search,
    standalone: isStandaloneDisplayMode(),
    onboarded: isResidentOnboarded(),
    sandboxUnlocked,
  });

  useEffect(() => {
    if (shouldRedirect) {
      navigate("/app", { replace: true });
    }
  }, [shouldRedirect, navigate]);

  const handleOpenGuide = () => {
    markResidentOnboarded();
    navigate("/app");
  };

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

  if (shouldRedirect) {
    return null;
  }

  const showStaffPortal = shouldShowStaffPortalOnLanding(sandboxUnlocked);

  return (
    <main className="w-full max-w-md min-h-dvh mx-auto px-5 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-white flex flex-col justify-between">
      <header className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
        <TalaLogo size="md" subtitle={t.common.appSubtitle} />
        <LanguageToggle />
      </header>

      <section className="py-8 space-y-6">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] leading-tight">
            {t.landing.title}
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            {t.landing.subtitle}
          </p>
        </div>

        <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
          <div className="py-3 flex items-start gap-3">
            <WifiOff
              className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-xs text-[#475569] leading-relaxed">
              <strong className="font-semibold text-[#0F172A]">
                {t.landing.offlineFeatureTitle}
              </strong>{" "}
              {t.landing.offlineFeatureBody}
            </p>
          </div>
          <div className="py-3 flex items-start gap-3">
            <ShieldCheck
              className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-xs text-[#475569] leading-relaxed">
              <strong className="font-semibold text-[#0F172A]">
                {t.landing.privacyFeatureTitle}
              </strong>{" "}
              {t.landing.privacyFeatureBody}
            </p>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={handleOpenGuide}
            className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
          >
            <span>{t.landing.openGuideCta}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sandbox-gated Offline Simulator Bar (?sandbox=1 only) */}
        {sandboxUnlocked && (
          <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 flex-wrap">
                <CloudOff
                  className="w-3.5 h-3.5 text-[#B45309] shrink-0"
                  aria-hidden="true"
                />
                <span>{t.trustBar.simulateOffline}</span>
                {pendingOutboxCount > 0 && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] font-semibold">
                    {pendingOutboxCount} {t.trustBar.queuedSuffix}
                  </span>
                )}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                {t.landing.simulateOfflineHint}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={simulatedOffline}
              onClick={() => void handleToggleSimOffline()}
              className={`shrink-0 min-h-[48px] min-w-[56px] px-3 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                simulatedOffline
                  ? "bg-[#B45309] border-[#B45309] text-white"
                  : "bg-white border-[#E2E8F0] text-[#0F172A] hover:border-[#0F766E]"
              }`}
            >
              {simulatedOffline ? "ON" : "OFF"}
            </button>
          </div>
        )}
      </section>

      <footer className="space-y-3 pt-4">
        <MedicalDisclaimer compact />
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-xs font-sans text-[#64748B] leading-relaxed max-w-[34ch]">
            {t.landing.footerLine}
          </p>
          {showStaffPortal && (
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="min-h-[48px] min-w-[48px] px-3 text-xs font-medium text-[#475569] hover:text-[#0F766E] underline underline-offset-2 transition-colors duration-150 cursor-pointer"
            >
              {t.landing.staffPortalCta}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
