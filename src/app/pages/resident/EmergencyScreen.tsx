import {
  AlertTriangle,
  Phone,
  ArrowLeft,
  Shield,
  ChevronRight,
  Lock,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../services/localDB";
import { NATIONAL_EMERGENCY_NUMBER } from "../../constants/emergency";
import { FALLBACK_CONTACTS } from "../../constants/fallbackSeed";
import { sanitizeDialNumber } from "../../utils/personalContacts";
import { useLanguage } from "../../context/LanguageContext";

interface EmergencyScreenProps {
  onBack: () => void;
  onContacts?: () => void;
}

const NATIONWIDE_HOTLINES = FALLBACK_CONTACTS.filter(
  (c) => c.phone !== NATIONAL_EMERGENCY_NUMBER,
);
const NATIONWIDE_SEED_IDS = new Set(FALLBACK_CONTACTS.map((c) => c.id));

export function EmergencyScreen({ onBack, onContacts }: EmergencyScreenProps) {
  const { t } = useLanguage();

  const personalContacts =
    useLiveQuery(
      () => db.personalContacts.orderBy("createdAt").reverse().toArray(),
      [],
    ) || [];

  const syncedFacilities =
    useLiveQuery(
      () =>
        db.contacts
          .filter(
            (c) =>
              !NATIONWIDE_SEED_IDS.has(c.id) &&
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
        {/* Device-Only Personal Local Contacts (1-Tap Dialing Offline) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-[#0F172A]">
                {t.emergency.personalContactsHeading}
              </h2>
              <p className="text-[11px] text-[#64748B] flex items-center gap-1 mt-0.5">
                <Lock className="w-3 h-3 text-[#0F766E] shrink-0" aria-hidden="true" />
                <span>{t.contacts.localContacts.privacyNote}</span>
              </p>
            </div>
            {onContacts && (
              <button
                type="button"
                onClick={onContacts}
                className="min-h-[44px] px-2 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
              >
                <span>{t.emergency.manageLocalContacts}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {personalContacts.length > 0 ? (
            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {personalContacts.map((item) => (
                <div
                  key={item.id ?? `${item.name}-${item.createdAt}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {item.name}
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] text-[10px] font-semibold">
                        {t.contacts.localContacts.labelNames[item.label]}
                      </span>
                    </div>
                    <p className="text-xs font-mono font-semibold text-[#0F172A] mt-0.5">
                      {item.phone}
                    </p>
                  </div>
                  <a
                    href={`tel:${sanitizeDialNumber(item.phone)}`}
                    aria-label={`${t.common.callNow} ${item.name}`}
                    className="min-w-[48px] min-h-[48px] px-3.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.common.callNow}</span>
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-3.5 py-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <p className="text-xs text-[#475569] leading-relaxed">
                {t.emergency.noPersonalContactsHint}
              </p>
            </div>
          )}
        </section>

        {/* Verified Nationwide PH Emergency Hotlines (flat hairline rows) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-[#0F172A]">
              {t.emergency.nationalHotlinesHeading}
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
            {NATIONWIDE_HOTLINES.map((contact) => {
              const is247 = contact.role.includes("24/7");
              const isEmergency = contact.type === "Emergency";
              return (
                <div
                  key={contact.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {contact.name}
                      </p>
                      {is247 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] font-mono text-[10px] font-semibold">
                          {t.common.open247}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {contact.role}
                    </p>
                    <p className="text-xs font-mono font-semibold text-[#0F172A] mt-0.5">
                      {contact.phone}
                    </p>
                  </div>

                  <a
                    href={`tel:${sanitizeDialNumber(contact.phone)}`}
                    aria-label={`${t.common.callNow} ${contact.name}`}
                    className={`min-w-[48px] min-h-[48px] px-3.5 rounded-lg text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150 ${
                      isEmergency
                        ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                        : "bg-[#0F766E] hover:bg-[#115E59]"
                    }`}
                  >
                    <Phone className="w-4 h-4" />
                    <span>{t.common.callNow}</span>
                  </a>
                </div>
              );
            })}
          </div>
        </section>

        {/* Additional Synced Local Health Facilities from Supabase (when configured) */}
        {syncedFacilities.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-[#0F172A]">
              {t.emergency.localDirectoryHeading}
            </h2>
            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {syncedFacilities.slice(0, 3).map((station) => (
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
                    href={`tel:${sanitizeDialNumber(station.phone)}`}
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
