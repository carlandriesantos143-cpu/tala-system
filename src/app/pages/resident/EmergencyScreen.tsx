import { AlertTriangle, Phone, ArrowLeft, Shield, ChevronRight } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../services/localDB";
import { NATIONAL_EMERGENCY_NUMBER } from "../../constants/emergency";
import { useLanguage } from "../../context/LanguageContext";

interface EmergencyScreenProps {
  onBack: () => void;
  onContacts?: () => void;
}

const nationalHotlines = [
  {
    name: "Philippine Red Cross",
    number: "143",
    description: "Ambulance, blood, and disaster response",
    type: "Emergency",
  },
  {
    name: "NDRRMC Operations Center",
    number: "(02) 8911-5061",
    description: "National disaster coordination",
    type: "Disaster",
  },
  {
    name: "DOH Public Health Hotline",
    number: "(02) 8651-7800",
    description: "Department of Health inquiries",
    type: "Health",
  },
  {
    name: "Bureau of Fire Protection",
    number: "(02) 8426-0219",
    description: "Fire & rescue assistance",
    type: "Fire",
  },
];

export function EmergencyScreen({ onBack, onContacts }: EmergencyScreenProps) {
  const { t } = useLanguage();

  const localStations =
    useLiveQuery(
      () =>
        db.contacts
          .filter(
            (c) =>
              (!c.status || c.status.toLowerCase() === "active") &&
              (c.type === "Health Center" || c.type === "Hospital"),
          )
          .toArray(),
      [],
    ) || [];

  return (
    <div className="min-h-full bg-white pb-6">
      {/* High-Clarity Emergency Header (zero glassmorphism/pulse bloat) */}
      <div className="bg-[#DC2626] px-4 pt-3 pb-5 text-white">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ml-1 mb-2 inline-flex items-center gap-1.5 text-white/90 hover:text-white text-xs font-medium cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.common.back}</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {t.emergency.title}
            </h1>
            <p className="text-xs text-white/90 mt-0.5">
              {t.emergency.subtitle}
            </p>
          </div>
        </div>

        {/* Immediate 1-tap 911 CTA */}
        <a
          href={`tel:${NATIONAL_EMERGENCY_NUMBER}`}
          className="mt-4 w-full min-h-[56px] px-4 py-3 rounded-lg bg-white text-[#DC2626] hover:bg-[#FEF2F2] font-bold text-base flex items-center justify-center gap-2.5 transition-colors duration-150"
        >
          <Phone className="w-5 h-5 shrink-0" />
          <span>{t.emergency.call911Title}</span>
        </a>
        <p className="text-[11px] text-white/90 text-center mt-1.5">
          {t.emergency.nationalHotlineSub}
        </p>
      </div>

      <div className="px-4 py-5 space-y-6">
        {/* National 24/7 Hotlines (flat hairline rows) */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-[#0F172A]">
            {t.emergency.nationalHotlinesHeading}
          </h2>
          <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {nationalHotlines.map((contact) => (
              <div
                key={contact.name}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {contact.name}
                    </p>
                    <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] font-mono text-[10px] font-semibold">
                      {t.common.open247}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {contact.description}
                  </p>
                  <p className="text-xs font-mono font-semibold text-[#0F172A] mt-0.5">
                    {contact.number}
                  </p>
                </div>

                <a
                  href={`tel:${contact.number.replace(/[^0-9+]/g, "")}`}
                  aria-label={`${t.common.callNow} ${contact.name}`}
                  className="min-w-[48px] min-h-[48px] px-3.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150"
                >
                  <Phone className="w-4 h-4" />
                  <span>{t.common.callNow}</span>
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Saved Local Health Stations from IndexedDB */}
        {localStations.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#0F172A]">
                {t.emergency.localDirectoryHeading}
              </h2>
              {onContacts && (
                <button
                  type="button"
                  onClick={onContacts}
                  className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59] inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{t.emergency.viewAllContacts}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {localStations.slice(0, 3).map((station) => (
                <div
                  key={station.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {station.name}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {station.location}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#0F172A] mt-0.5">
                      {station.phone}
                    </p>
                  </div>
                  <a
                    href={`tel:${station.phone.replace(/[^0-9+]/g, "")}`}
                    aria-label={`${t.common.callNow} ${station.name}`}
                    className="min-w-[48px] min-h-[48px] px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.common.callNow}</span>
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Immediate Steps While Waiting */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#0F172A]">
              {t.emergency.whileWaitingHeading}
            </h2>
          </div>

          <ol className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {t.emergency.immediateSteps.map((item, i) => (
              <li key={item.step} className="py-3 flex items-start gap-3">
                <span className="w-6 h-6 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {item.step}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Footer Emergency Notice */}
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5">
          <p className="text-xs text-[#991B1B] leading-relaxed">
            {t.emergency.footerNote}
          </p>
        </div>
      </div>
    </div>
  );
}
