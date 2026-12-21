import { Info } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

interface MedicalDisclaimerProps {
  compact?: boolean;
  showIndependenceNote?: boolean;
  className?: string;
}

/**
 * Calm, non-intrusive public health scope disclaimer required on resident
 * triage, guide, and landing screens (bilingual FIL | EN).
 */
export function MedicalDisclaimer({
  compact = false,
  showIndependenceNote = false,
  className = "",
}: MedicalDisclaimerProps) {
  const { t } = useLanguage();

  return (
    <aside
      aria-label="Medical disclaimer"
      className={`border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] rounded-lg ${
        compact ? "px-3.5 py-2.5" : "px-4 py-3"
      } ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <Info
          className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-1 text-left">
          <p className="text-xs leading-relaxed text-[#475569]">
            <strong className="font-semibold text-[#0F172A]">
              {t.disclaimer.lead}
            </strong>{" "}
            {t.disclaimer.body}
          </p>
          {showIndependenceNote && (
            <p className="text-[11px] leading-snug text-[#64748B]">
              {t.disclaimer.independenceNote}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
