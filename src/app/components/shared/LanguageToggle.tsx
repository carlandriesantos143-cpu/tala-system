import { useLanguage } from "../../context/LanguageContext";

interface LanguageToggleProps {
  className?: string;
}

/**
 * Compact 1-tap bilingual toggle (`FIL | EN`) persisted in localStorage.
 * Meets >= 44px touch height while remaining compact on 360px viewports.
 */
export function LanguageToggle({ className = "" }: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center p-0.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang("fil")}
        aria-pressed={lang === "fil"}
        className={`min-h-[44px] min-w-[40px] px-2.5 rounded-md text-xs font-semibold transition-colors duration-150 cursor-pointer ${
          lang === "fil"
            ? "bg-[#0F766E] text-white"
            : "text-[#475569] hover:text-[#0F172A]"
        }`}
      >
        FIL
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        aria-pressed={lang === "en"}
        className={`min-h-[44px] min-w-[40px] px-2.5 rounded-md text-xs font-semibold transition-colors duration-150 cursor-pointer ${
          lang === "en"
            ? "bg-[#0F766E] text-white"
            : "text-[#475569] hover:text-[#0F172A]"
        }`}
      >
        EN
      </button>
    </div>
  );
}
