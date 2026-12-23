import { useState } from "react";
import {
  FileText,
  Phone,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Stethoscope,
  Lightbulb,
  Bell,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../services/localDB";
import { MedicalDisclaimer } from "../../components/shared/MedicalDisclaimer";
import { InstallPrompt } from "../../components/shared/InstallPrompt";
import { useLanguage } from "../../context/LanguageContext";
import {
  localizeFallbackAlert,
  localizeFallbackArticle,
} from "../../constants/fallbackSeed";

interface HomeScreenProps {
  onStartTriage: () => void;
  onArticles: () => void;
  onOpenArticle: (articleId: string) => void;
  onContacts: () => void;
  onEmergency: () => void;
}

function extractFirstSentence(content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  const match = normalized.match(/^[^.!?]+[.!?]/);
  if (match && match[0].length <= 160) return match[0];
  return normalized.length > 140
    ? `${normalized.slice(0, 137).trim()}...`
    : normalized;
}

export function HomeScreen({
  onStartTriage,
  onArticles,
  onOpenArticle,
  onContacts,
  onEmergency,
}: HomeScreenProps) {
  const { lang, t } = useLanguage();
  const [expandedAlerts, setExpandedAlerts] = useState<Set<string>>(new Set());

  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? t.home.greetingMorning
      : hour < 18
        ? t.home.greetingAfternoon
        : t.home.greetingEvening;

  const rawAlerts =
    useLiveQuery(
      () =>
        db.alerts
          .filter((alert) => alert.status.toLowerCase() === "active")
          .toArray(),
      [],
    ) || [];

  const activeAlerts = rawAlerts.map((a) => localizeFallbackAlert(a, lang));

  const rawArticles =
    useLiveQuery(
      () =>
        db.articles
          .filter(
            (a) =>
              a.status.toLowerCase() === "published" ||
              a.status.toLowerCase() === "active",
          )
          .limit(5)
          .toArray(),
      [],
    ) || [];

  const articles = rawArticles.map((a) => localizeFallbackArticle(a, lang));

  const featuredArticle =
    articles.length > 0
      ? articles[new Date().getDate() % articles.length]
      : null;

  const tipExcerpt = featuredArticle
    ? extractFirstSentence(featuredArticle.content) || featuredArticle.title
    : t.home.defaultDailyTip;

  const toggleAlertExpanded = (id: string) => {
    setExpandedAlerts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="px-4 py-5 space-y-5 bg-white">
      {/* Calm Clinical Greeting */}
      <section className="space-y-1 pb-4 border-b border-[#E2E8F0]">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
          {greeting}
        </h1>
        <p className="text-sm text-[#475569]">{t.home.prompt}</p>
      </section>

      {/* Non-blocking inline PWA install banner (HomeScreen only) */}
      <InstallPrompt />

      {/* Primary Action: Start Health Triage */}
      <button
        type="button"
        onClick={onStartTriage}
        className="w-full min-h-[68px] px-4 py-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white flex items-center gap-3.5 text-left transition-colors duration-150 cursor-pointer"
      >
        <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
          <Stethoscope
            className="w-6 h-6 text-white"
            strokeWidth={2}
            aria-hidden="true"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-base font-bold leading-snug">
            {t.home.startTriageTitle}
          </p>
          <p className="text-xs text-white mt-0.5 leading-snug">
            {t.home.startTriageSub}
          </p>
        </div>
        <ChevronRight
          className="w-5 h-5 text-white shrink-0"
          aria-hidden="true"
        />
      </button>

      {/* Quick Actions (Guides & Local Health Stations) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onArticles}
          className="min-h-[88px] p-4 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] flex flex-col items-start justify-between gap-2 text-left transition-colors duration-150 cursor-pointer"
        >
          <FileText
            className="w-5 h-5 text-[#0F766E]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-[#0F172A] leading-tight">
              {t.home.guidesTitle}
            </p>
            <p className="text-xs text-[#475569] mt-0.5 leading-snug">
              {t.home.guidesSub}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onContacts}
          className="min-h-[88px] p-4 rounded-xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] flex flex-col items-start justify-between gap-2 text-left transition-colors duration-150 cursor-pointer"
        >
          <Phone
            className="w-5 h-5 text-[#0F766E]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-[#0F172A] leading-tight">
              {t.home.contactsTitle}
            </p>
            <p className="text-xs text-[#475569] mt-0.5 leading-snug">
              {t.home.contactsSub}
            </p>
          </div>
        </button>
      </div>

      {/* High-Clarity Emergency SOS Action */}
      <button
        type="button"
        onClick={onEmergency}
        className="w-full min-h-[60px] px-4 py-3.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] flex items-center gap-3 text-left transition-colors duration-150 cursor-pointer"
      >
        <div className="w-10 h-10 rounded-lg bg-[#DC2626] flex items-center justify-center shrink-0">
          <AlertTriangle
            className="w-5 h-5 text-white"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[#991B1B] leading-snug">
            {t.home.emergencyTitle}
          </p>
          <p className="text-xs text-[#B91C1C] leading-snug">
            {t.home.emergencySub}
          </p>
        </div>
        <ChevronRight
          className="w-5 h-5 text-[#B91C1C] shrink-0"
          aria-hidden="true"
        />
      </button>

      {/* Active Advisories (expandable hairline list, never permanently clamped) */}
      {activeAlerts.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#0F172A]">
              {t.home.advisoriesHeading}
            </h2>
          </div>

          <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden">
            {activeAlerts.map((alert) => {
              const high =
                alert.priority === "Critical" || alert.priority === "High";
              const isExpanded = expandedAlerts.has(alert.id);
              const isLong = alert.description.length > 110;
              return (
                <div
                  key={alert.id}
                  className={`p-3.5 border-l-4 ${
                    high
                      ? "border-l-[#DC2626] bg-[#FEF2F2]/40"
                      : "border-l-[#D97706] bg-[#FFFBEB]/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F172A] leading-snug">
                      {alert.title}
                    </p>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                        high
                          ? "bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]"
                          : "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]"
                      }`}
                    >
                      {alert.priority}
                    </span>
                  </div>
                  <p
                    className={`text-xs text-[#475569] mt-1.5 leading-relaxed ${
                      !isExpanded && isLong ? "line-clamp-2" : ""
                    }`}
                  >
                    {alert.description}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <p className="text-[11px] font-mono text-[#64748B]">
                      {alert.area || t.home.communityAdvisoryFallback}
                    </p>
                    {isLong && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleAlertExpanded(alert.id)}
                        className="min-h-[48px] px-2 -my-2 -mr-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] cursor-pointer shrink-0"
                      >
                        <span>
                          {isExpanded
                            ? t.common.showLess
                            : t.common.readFullAdvisory}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Actionable Daily Health Tip */}
      <section className="py-3.5 border-t border-[#E2E8F0] space-y-2">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[#0F172A]">
            {t.home.dailyTipHeading}
          </h2>
        </div>
        {featuredArticle && (
          <p className="text-sm font-semibold text-[#0F172A] leading-snug">
            {featuredArticle.title}
          </p>
        )}
        <p className="text-xs text-[#475569] leading-relaxed">{tipExcerpt}</p>
        {featuredArticle && (
          <button
            type="button"
            onClick={() => onOpenArticle(featuredArticle.id)}
            className="min-h-[48px] px-3 -ml-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] hover:bg-[#F8FAFC] rounded-lg transition-colors duration-150 cursor-pointer"
          >
            <span>{t.common.readGuide}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </section>

      <MedicalDisclaimer compact showIndependenceNote />
    </div>
  );
}
