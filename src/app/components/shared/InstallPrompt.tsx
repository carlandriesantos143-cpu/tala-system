import React, { useState, useEffect } from "react";
import { Download, X } from "lucide-react";

export function InstallPrompt() {
  // Dito natin ise-save yung event galing sa browser
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    // 1. Aabangan natin kung papayag si Chrome na i-install ang app
    const handleBeforeInstallPrompt = (e: Event) => {
      // Pipigilan natin yung default na behavior ng browser
      e.preventDefault();
      // Ise-save natin yung event para magamit natin sa button natin
      setDeferredPrompt(e);
      // Ipapalabas natin yung custom banner natin
      setShowPrompt(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // 2. Aabangan kung successful ang pag-install
    window.addEventListener("appinstalled", () => {
      setDeferredPrompt(null);
      setShowPrompt(false);
      console.log("[TALA] PWA was installed successfully!");
    });

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    // Ipapalabas na natin yung totoong Google Chrome install prompt
    deferredPrompt.prompt();

    // Hihintayin natin ang sagot ng user (kung in-accept o kinancel)
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`[TALA] User install choice: ${outcome}`);

    // Pagkatapos sumagot ng user, itatago na natin ang banner
    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  // Kung hindi installable (or na-install na), huwag magpakita ng kahit ano
  if (!showPrompt) return null;

  return (
    <div className="no-print fixed bottom-4 left-4 right-4 z-[90] md:left-auto md:right-4 md:w-96 bg-white rounded-xl shadow-sm border border-[#E2E8F0] p-4 flex items-start gap-3 transition-colors duration-150">
      <div className="bg-[#F0FDFA] border border-[#CCFBF1] p-2.5 rounded-lg text-[#0F766E] shrink-0">
        <Download className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-[#0F172A] font-semibold text-sm">Install TALA</h4>
        <p className="text-[#475569] text-xs mt-1 mb-3 leading-relaxed">
          Add TALA to your home screen for instant offline access to triage and
          emergency hotlines.
        </p>
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full min-h-[44px] bg-[#0F766E] hover:bg-[#115E59] text-white px-3 py-2 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer"
        >
          Install App
        </button>
      </div>
      <button
        type="button"
        onClick={() => setShowPrompt(false)}
        aria-label="Close install prompt"
        title="Close install prompt"
        className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}