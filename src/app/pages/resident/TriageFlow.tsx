import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  ArrowLeft,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Baby,
  User,
  Users,
  Stethoscope,
  CircleAlert,
  CircleCheck,
  Clock,
  X,
  XCircle,
  Phone,
  RotateCcw,
  Home,
  Copy,
  Check,
  Printer,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { db } from "../../services/localDB";
import {
  getCachedConnectivity,
  queueTriageSession,
  selfRepair,
} from "../../services/syncService";
import { initialData } from "../../triage/initialData";
import {
  localizeSeverityLabel,
  localizeTriageData,
  localizeUrgencyLabel,
} from "../../triage/triageTranslations";
import { MedicalDisclaimer } from "../../components/shared/MedicalDisclaimer";
import { AccessibleModal } from "../../components/ui/AccessibleModal";
import { useLanguage } from "../../context/LanguageContext";
import type { ResidentTranslations } from "../../constants/i18n";
import type {
  Urgency,
  ResultConfig,
  TriageFlowData,
  SymptomCluster,
} from "../../triage/types";
import {
  isVisibleForAge,
  effectiveUrgency,
  urgencyRank,
} from "../../triage/types";
import { walkCluster } from "../../triage/traversal";
import { NATIONAL_EMERGENCY_NUMBER } from "../../constants/emergency";

type CareTier = "red" | "amber" | "green";

function mapUrgencyToCareTier(urgency: Urgency): CareTier {
  if (urgency === "Emergency") return "red";
  if (urgency === "Urgent" || urgency === "Semi-Urgent") return "amber";
  return "green";
}

function safeConsultResult(
  urgency: Urgency,
  t: ResidentTranslations,
  displayUrgency: string,
): ResultConfig {
  return {
    urgency,
    title: `${displayUrgency}: ${t.triage.safeFallback.titleSuffix}`,
    description: t.triage.safeFallback.description,
    defaultAction: t.triage.safeFallback.defaultAction,
    escalationNote: t.triage.safeFallback.escalationNote,
    color: "amber",
  };
}

interface TriageFlowProps {
  onBack: () => void;
  onEmergency: () => void;
  onContacts?: () => void;
}

type Step = 1 | 2 | 3 | 4 | 5;

const ageIcons = [Baby, Baby, User, User, User, Users, Users];

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function TriageFlow({
  onBack,
  onEmergency,
  onContacts,
}: TriageFlowProps) {
  const { lang, t } = useLanguage();
  const storedConfig = useLiveQuery(() => db.triageConfig.toArray());
  const isLoading = storedConfig === undefined;

  // Canonical protocol data (English keys preserved for anonymous analytics)
  const rawProtocolData: TriageFlowData = useMemo(() => {
    if (storedConfig && storedConfig.length > 0) {
      try {
        const rawData = storedConfig[0].data;
        const parsed = (
          typeof rawData === "string" ? JSON.parse(rawData) : rawData
        ) as TriageFlowData;
        if (
          parsed &&
          Array.isArray(parsed.ageGroups) &&
          Array.isArray(parsed.symptomClusters)
        ) {
          return parsed;
        }
      } catch (err) {
        console.error(
          "[TALA] Failed to parse triage config, using bundled fallback:",
          err,
        );
      }
    }
    return initialData;
  }, [storedConfig]);

  // Localized protocol view for resident display (EN or FIL)
  const data = useMemo(
    () => localizeTriageData(rawProtocolData, lang),
    [rawProtocolData, lang],
  );

  useEffect(() => {
    if (storedConfig && storedConfig.length === 0) {
      void selfRepair();
    }
  }, [storedConfig]);

  const [step, setStep] = useState<Step>(1);
  const [agreed, setAgreed] = useState(false);
  const [selectedAge, setSelectedAge] = useState<number | null>(null);
  const [selectedUserType, setSelectedUserType] = useState<number | null>(null);
  const [checkedFlags, setCheckedFlags] = useState<Set<number>>(new Set());
  const [activeCluster, setActiveCluster] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  const [finalUrgency, setFinalUrgency] = useState<Urgency | null>(null);
  const [completedAtIso, setCompletedAtIso] = useState<string>("");
  const [wasLoggedOffline, setWasLoggedOffline] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const loggedRef = useRef(false);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const hasMountedStepRef = useRef(false);

  // Move focus to the active step heading on step transitions (WCAG 2.4.3)
  useEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      return;
    }
    stepHeadingRef.current?.focus();
  }, [step]);

  const getVisibleClusters = useCallback((): SymptomCluster[] => {
    return (data.symptomClusters ?? [])
      .filter((c) => isVisibleForAge(c.ageGroupIds, selectedAge))
      .map((c) => ({
        ...c,
        questions: (c.questions ?? []).filter((q) =>
          isVisibleForAge(q.ageGroupIds, selectedAge),
        ),
      }))
      .filter((c) => c.questions.length > 0);
  }, [data, selectedAge]);

  const visibleClusters = useMemo(
    () => getVisibleClusters(),
    [getVisibleClusters],
  );

  // Eliminate Step 4 dead-start: auto-select first visible category
  useEffect(() => {
    if (step !== 4 || visibleClusters.length === 0) return;
    const stillVisible = visibleClusters.some((c) => c.id === activeCluster);
    if (!stillVisible) {
      setActiveCluster(visibleClusters[0].id);
    }
  }, [step, visibleClusters, activeCluster]);

  const resolveResultConfig = useCallback(
    (urgency: Urgency): ResultConfig => {
      const match = data.resultConfigs?.find((r) => r.urgency === urgency);
      return (
        match ??
        safeConsultResult(urgency, t, localizeUrgencyLabel(urgency, lang))
      );
    },
    [data.resultConfigs, t, lang],
  );

  // Derive Step 5 result dynamically so toggling FIL | EN on Step 5 updates live!
  const finalResult: ResultConfig | null = useMemo(() => {
    if (!finalUrgency) return null;
    return resolveResultConfig(finalUrgency);
  }, [finalUrgency, resolveResultConfig]);

  const determineUrgency = useCallback((): Urgency => {
    if (visibleClusters.length === 0) {
      return "Semi-Urgent";
    }

    let highestUrgency: Urgency = "Non-Urgent";
    let anyTerminal = false;
    for (const cluster of visibleClusters) {
      const walk = walkCluster(cluster, answers, selectedAge);
      if (walk.terminal) {
        anyTerminal = true;
        if (urgencyRank[walk.terminal] > urgencyRank[highestUrgency]) {
          highestUrgency = walk.terminal;
        }
      }
    }

    return anyTerminal ? highestUrgency : "Semi-Urgent";
  }, [answers, selectedAge, visibleClusters]);

  const logTriageSession = useCallback(
    (urgency: Urgency | null, completed = true) => {
      const nowIso = new Date().toISOString();
      const offlineNow = !getCachedConnectivity();
      // Keep canonical English labels in anonymous analytics so FIL/EN don't split charts
      const ageLabel =
        rawProtocolData.ageGroups.find((a) => a.id === selectedAge)?.label ??
        null;
      const userTypeLabel =
        rawProtocolData.userTypes.find((u) => u.id === selectedUserType)
          ?.label ?? null;
      const rawClusters = (rawProtocolData.symptomClusters ?? [])
        .filter((c) => isVisibleForAge(c.ageGroupIds, selectedAge))
        .map((c) => ({
          ...c,
          questions: (c.questions ?? []).filter((q) =>
            isVisibleForAge(q.ageGroupIds, selectedAge),
          ),
        }))
        .filter((c) => c.questions.length > 0);
      const flaggedClusters = rawClusters
        .filter((c) => walkCluster(c, answers, selectedAge).started)
        .map((c) => c.name);

      if (completed) {
        setCompletedAtIso(nowIso);
        setWasLoggedOffline(offlineNow);
      }

      void queueTriageSession({
        urgency_result: urgency,
        age_group: ageLabel,
        user_type: userTypeLabel,
        red_flag_count: checkedFlags.size,
        flagged_clusters: flaggedClusters,
        completed,
        is_offline: offlineNow,
        created_at: nowIso,
      });
      loggedRef.current = true;
    },
    [rawProtocolData, answers, selectedAge, selectedUserType, checkedFlags],
  );

  const maybeLogAbandonment = () => {
    const engaged = step >= 2 && selectedAge !== null;
    if (engaged && !loggedRef.current) {
      logTriageSession(null, false);
    }
  };
  const abandonRef = useRef(maybeLogAbandonment);
  abandonRef.current = maybeLogAbandonment;

  useEffect(() => {
    return () => abandonRef.current();
  }, []);

  const toggleFlag = (id: number) => {
    setCheckedFlags((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isStep4Complete = () => {
    const walks = visibleClusters.map((c) =>
      walkCluster(c, answers, selectedAge),
    );
    const anyComplete = walks.some((w) => w.complete);
    const startedAllComplete = walks
      .filter((w) => w.started)
      .every((w) => w.complete);
    return anyComplete && startedAllComplete;
  };

  const canNext = () => {
    switch (step) {
      case 1:
        return agreed;
      case 2:
        return selectedAge !== null && selectedUserType !== null;
      case 3:
        return true;
      case 4:
        if (visibleClusters.length === 0) return true;
        return isStep4Complete();
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (step === 3 && checkedFlags.size > 0) {
      setFinalUrgency("Emergency");
      logTriageSession("Emergency", true);
      setStep(5);
      return;
    }
    if (step === 4) {
      const urgency = determineUrgency();
      setFinalUrgency(urgency);
      logTriageSession(urgency, true);
      setStep(5);
      return;
    }
    setStep((s) => Math.min(s + 1, 5) as Step);
  };

  const handlePrev = () => {
    if (step === 1) {
      onBack();
      return;
    }
    setStep((s) => Math.max(s - 1, 1) as Step);
  };

  const restartTriage = () => {
    setStep(1);
    setAgreed(false);
    setSelectedAge(null);
    setSelectedUserType(null);
    setCheckedFlags(new Set());
    setActiveCluster(null);
    setAnswers({});
    setFinalUrgency(null);
    setCompletedAtIso("");
    setCopied(false);
    loggedRef.current = false;
  };

  const handleExitClick = () => {
    if (step >= 2 && step < 5) setShowExitConfirm(true);
    else onBack();
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-white p-6 text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#0F766E] border-t-transparent mb-3" />
        <p className="text-[#64748B] text-sm">{t.common.loading}</p>
      </div>
    );
  }

  const enabledAgeGroups = data.ageGroups.filter((a) => a.enabled);
  const enabledUserTypes = data.userTypes.filter((u) => u.enabled);
  const activeVisibleCluster = visibleClusters.find(
    (c) => c.id === activeCluster,
  );
  const activeWalk = activeVisibleCluster
    ? walkCluster(activeVisibleCluster, answers, selectedAge)
    : null;

  const selectedAgeLabel = enabledAgeGroups.find(
    (a) => a.id === selectedAge,
  )?.label;
  const selectedUserTypeLabel = enabledUserTypes.find(
    (u) => u.id === selectedUserType,
  )?.label;
  const screenedClusterNames = visibleClusters
    .filter((c) => walkCluster(c, answers, selectedAge).started)
    .map((c) => c.name);
  const flaggedRedFlagNames = (data.redFlags ?? [])
    .filter((f) => checkedFlags.has(f.id))
    .map((f) => f.symptom);

  const localeTag = lang === "fil" ? "fil-PH" : "en-PH";
  const formattedTimestamp = completedAtIso
    ? new Date(completedAtIso).toLocaleString(localeTag, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : new Date().toLocaleString(localeTag, {
        dateStyle: "medium",
        timeStyle: "short",
      });

  const handleCopySummary = async () => {
    if (!finalResult) return;
    const urgencyLabel = localizeUrgencyLabel(
      finalResult.urgency as Urgency,
      lang,
    );
    const summaryLines = [
      t.triage.summary.copyHeader,
      `${t.triage.summary.timestampLabel}: ${formattedTimestamp}`,
      `${t.triage.summary.tierLabel}: ${urgencyLabel}`,
      `${t.triage.summary.ageLabel}: ${selectedAgeLabel ?? t.triage.summary.none}`,
      `${t.triage.summary.userTypeLabel}: ${selectedUserTypeLabel ?? t.triage.summary.none}`,
      `${t.triage.summary.clustersLabel}: ${screenedClusterNames.length ? screenedClusterNames.join(", ") : t.triage.summary.none}`,
      `${t.triage.summary.redFlagsLabel}: ${flaggedRedFlagNames.length ? flaggedRedFlagNames.join("; ") : t.triage.summary.none}`,
      `${t.triage.summary.actionLabel}: ${finalResult.defaultAction}`,
      t.triage.summary.copyDisclaimer,
    ].join("\n");

    const ok = await copyTextWithFallback(summaryLines);
    if (ok) {
      setCopied(true);
      toast.success(t.triage.summary.copiedToast);
      setTimeout(() => setCopied(false), 2500);
    } else {
      toast.error(t.triage.summary.copyFailedToast);
    }
  };

  const renderQuestionCard = (
    q: (typeof visibleClusters)[number]["questions"][number],
  ) => {
    const answer = answers[q.id];
    const branchUrgency =
      answer !== undefined
        ? effectiveUrgency(answer ? q.yesBranch : q.noBranch, selectedAge)
        : null;
    const branchTier = branchUrgency
      ? mapUrgencyToCareTier(branchUrgency)
      : null;

    return (
      <div
        key={q.id}
        className="bg-white rounded-lg border border-[#E2E8F0] p-4 space-y-3"
      >
        <p className="text-sm font-medium text-[#0F172A] leading-relaxed">
          {q.question}
        </p>
        {/* Neutral brand-teal selected toggles; severity colors reserved strictly for outcomes */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-pressed={answer === true}
            onClick={() => setAnswers({ ...answers, [q.id]: true })}
            className={`min-h-[48px] rounded-lg border text-sm font-semibold transition-colors duration-150 cursor-pointer ${
              answer === true
                ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]"
            }`}
          >
            {t.triage.yes}
          </button>
          <button
            type="button"
            aria-pressed={answer === false}
            onClick={() => setAnswers({ ...answers, [q.id]: false })}
            className={`min-h-[48px] rounded-lg border text-sm font-semibold transition-colors duration-150 cursor-pointer ${
              answer === false
                ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#94A3B8]"
            }`}
          >
            {t.triage.no}
          </button>
        </div>

        {answer !== undefined && branchUrgency && (
          <div
            className={`p-3 rounded-lg border text-xs leading-relaxed ${
              branchTier === "red"
                ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                : branchTier === "amber"
                  ? "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                  : "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
            }`}
          >
            <p className="font-semibold">
              {answer ? q.yesBranch.label : q.noBranch.label} (
              {localizeUrgencyLabel(branchUrgency, lang)})
            </p>
            <p className="mt-0.5">
              {answer ? q.yesBranch.action : q.noBranch.action}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-full flex-col bg-white">
      {/* Compact Step Header (hidden on print) */}
      <div className="no-print px-4 py-3 bg-white border-b border-[#E2E8F0] shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={step === 5 ? onBack : handlePrev}
            aria-label={t.common.back}
            className="min-w-[48px] min-h-[48px] -ml-2 flex items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-[#0F172A] truncate">
              {t.triage.headerTitle}
            </p>
            <p className="text-xs text-[#64748B] font-mono">
              {t.triage.stepPrefix} {step} {t.triage.stepOf} ·{" "}
              {t.triage.stepLabels[step - 1]}
            </p>
          </div>

          {step < 5 && (
            <button
              type="button"
              onClick={handleExitClick}
              aria-label={t.common.exit}
              className="min-w-[48px] min-h-[48px] -mr-2 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Accessible hairline step progress indicator */}
        {step < 5 && (
          <ol
            aria-label={t.triage.progressAriaLabel}
            className="flex gap-1.5 mt-2.5 list-none p-0 m-0"
          >
            {t.triage.stepLabels.map((label, idx) => {
              const s = idx + 1;
              const isCurrent = s === step;
              return (
                <li
                  key={label}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`h-1.5 flex-1 rounded-full transition-colors duration-150 ${
                    s <= step ? "bg-[#0F766E]" : "bg-[#E2E8F0]"
                  }`}
                >
                  <span className="sr-only">
                    {t.triage.stepPrefix} {s}: {label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Accessible Exit Confirmation Dialog (native <dialog>, zero shadow) */}
      <AccessibleModal
        open={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        title={t.triage.exitTitle}
        description={t.triage.exitBody}
        titleId="triage-exit-title"
        maxWidthClassName="max-w-xs"
        showCloseButton={false}
        footer={
          <div className="w-full grid grid-cols-2 gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setShowExitConfirm(false)}
              className="min-h-[48px] rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-sm font-medium hover:bg-[#F8FAFC] cursor-pointer"
            >
              {t.common.continueLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowExitConfirm(false);
                onBack();
              }}
              className="min-h-[48px] rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
            >
              {t.common.exit}
            </button>
          </div>
        }
      />

      {/* Main Step Canvas */}
      <div className="print-clean flex-1 w-full px-4 py-5 space-y-5 overflow-auto scroll-pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]">
        {/* STEP 1: Disclaimer */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                <ShieldAlert
                  className="w-5 h-5 text-[#0F766E]"
                  aria-hidden="true"
                />
              </div>
              <div>
                <h2
                  ref={stepHeadingRef}
                  tabIndex={-1}
                  className="text-lg font-bold text-[#0F172A] focus:outline-none"
                >
                  {t.triage.disclaimerHeading}
                </h2>
              </div>
            </div>

            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4">
              <p className="text-xs text-[#92400E] leading-relaxed whitespace-pre-line">
                {data.disclaimer}
              </p>
            </div>

            <ul className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {t.triage.disclaimerBullets.map((item) => (
                <li key={item} className="py-3 flex items-start gap-2.5">
                  <CircleAlert
                    className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-xs text-[#475569] leading-relaxed">
                    {item}
                  </span>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => setAgreed(!agreed)}
              aria-pressed={agreed}
              className={`w-full min-h-[56px] flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                agreed
                  ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F172A]"
                  : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#94A3B8]"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                  agreed
                    ? "bg-[#0F766E] border-[#0F766E]"
                    : "bg-white border-[#94A3B8]"
                }`}
              >
                {agreed && (
                  <CheckCircle2
                    className="w-4 h-4 text-white"
                    aria-hidden="true"
                  />
                )}
              </div>
              <span className="text-sm font-medium leading-snug">
                {t.triage.disclaimerAgree}
              </span>
            </button>
          </div>
        )}

        {/* STEP 2: Patient Context */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-lg font-bold text-[#0F172A] focus:outline-none"
              >
                {t.triage.patientInfoHeading}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {t.triage.patientInfoSub}
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#0F172A]">
                {t.triage.ageGroupLabel}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {enabledAgeGroups.length > 0 ? (
                  enabledAgeGroups.map((ag, i) => {
                    const Icon = ageIcons[i] || User;
                    const active = selectedAge === ag.id;
                    return (
                      <button
                        key={ag.id}
                        type="button"
                        onClick={() => setSelectedAge(ag.id)}
                        aria-pressed={active}
                        className={`min-h-[56px] flex items-center gap-2.5 p-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                          active
                            ? "border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]"
                            : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#94A3B8]"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? "text-[#0F766E]" : "text-[#64748B]"
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {ag.label}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {ag.rangeDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-xs text-[#64748B]">
                    {t.triage.noAgeGroups}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#0F172A]">
                {t.triage.whoUsingLabel}
              </p>
              <div className="space-y-2">
                {enabledUserTypes.length > 0 ? (
                  enabledUserTypes.map((ut) => {
                    const active = selectedUserType === ut.id;
                    return (
                      <button
                        key={ut.id}
                        type="button"
                        onClick={() => setSelectedUserType(ut.id)}
                        aria-pressed={active}
                        className={`w-full min-h-[56px] flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                          active
                            ? "border-[#0F766E] bg-[#F0FDFA]"
                            : "border-[#E2E8F0] bg-white hover:border-[#94A3B8]"
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            active
                              ? "border-[#0F766E] bg-[#0F766E]"
                              : "border-[#94A3B8]"
                          }`}
                        >
                          {active && (
                            <div className="w-2 h-2 bg-white rounded-full" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold ${
                              active ? "text-[#0F766E]" : "text-[#0F172A]"
                            }`}
                          >
                            {ut.label}
                          </p>
                          <p className="text-xs text-[#64748B] leading-snug">
                            {ut.description}
                          </p>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-xs text-[#64748B]">
                    {t.triage.noUserTypes}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Red Flag Screening */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-lg font-bold text-[#0F172A] focus:outline-none"
              >
                {t.triage.redFlagsHeading}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {t.triage.redFlagsSub}
              </p>
            </div>

            {checkedFlags.size > 0 && (
              <div
                role="alert"
                className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 flex items-center gap-3"
              >
                <CircleAlert
                  className="w-5 h-5 text-[#DC2626] shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-[#B91C1C]">
                    {t.triage.emergencyDetectedTitle}
                  </p>
                  <p className="text-xs text-[#991B1B]">
                    {checkedFlags.size} {t.triage.emergencyDetectedSub}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {data.redFlags?.length > 0 ? (
                data.redFlags.map((flag) => {
                  const checked = checkedFlags.has(flag.id);
                  return (
                    <button
                      key={flag.id}
                      type="button"
                      onClick={() => toggleFlag(flag.id)}
                      aria-pressed={checked}
                      className={`w-full min-h-[56px] flex items-start gap-3 px-4 py-3 rounded-lg border text-left transition-colors duration-150 cursor-pointer ${
                        checked
                          ? "border-[#DC2626] bg-[#FEF2F2]"
                          : "border-[#E2E8F0] bg-white hover:border-[#94A3B8]"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                          checked
                            ? "bg-[#DC2626] border-[#DC2626]"
                            : "bg-white border-[#94A3B8]"
                        }`}
                      >
                        {checked && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-white"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            checked ? "text-[#991B1B]" : "text-[#0F172A]"
                          }`}
                        >
                          {flag.symptom}
                        </p>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                            flag.severity === "Critical"
                              ? "bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]"
                              : "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]"
                          }`}
                        >
                          {localizeSeverityLabel(flag.severity, lang)}
                        </span>
                      </div>
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-[#64748B] text-center py-4">
                  {t.triage.noRedFlagsConfigured}
                </p>
              )}
            </div>

            {checkedFlags.size === 0 && (
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3.5 flex items-center gap-2.5">
                <CircleCheck
                  className="w-4 h-4 text-[#15803D] shrink-0"
                  aria-hidden="true"
                />
                <p className="text-xs text-[#166534]">{t.triage.ifNoneApply}</p>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Symptom Clusters */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2
                ref={stepHeadingRef}
                tabIndex={-1}
                className="text-lg font-bold text-[#0F172A] focus:outline-none"
              >
                {t.triage.symptomsHeading}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {t.triage.symptomsSub}
              </p>
            </div>

            {visibleClusters.length === 0 && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4 flex items-start gap-3">
                <CircleAlert
                  className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-semibold text-[#92400E]">
                    {t.triage.noAgeQuestionsTitle}
                  </p>
                  <p className="text-xs text-[#92400E] mt-0.5 leading-relaxed">
                    {t.triage.noAgeQuestionsBody}
                  </p>
                </div>
              </div>
            )}

            {/* Scannable wrapped category chip grid (zero hidden off-screen pills) */}
            {visibleClusters.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {visibleClusters.map((cluster) => {
                  const active = activeCluster === cluster.id;
                  const walk = walkCluster(cluster, answers, selectedAge);
                  const complete = walk.complete;
                  const inProgress = walk.started && !walk.complete;
                  return (
                    <button
                      key={cluster.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setActiveCluster(cluster.id)}
                      className={`min-h-[48px] px-3.5 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer inline-flex items-center gap-1.5 ${
                        active
                          ? "bg-[#0F766E] text-white border-[#0F766E]"
                          : complete
                            ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                            : inProgress
                              ? "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]"
                              : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8]"
                      }`}
                    >
                      <span>{cluster.name}</span>
                      {complete && (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="sr-only">
                            {t.triage.completedLabel}
                          </span>
                        </span>
                      )}
                      {inProgress && !active && (
                        <span className="inline-flex items-center gap-1 text-[11px]">
                          <Clock
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t.triage.inProgressLabel}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Questions (auto-expanded first visible category) */}
            {visibleClusters.length > 0 &&
              (activeVisibleCluster && activeWalk ? (
                <div className="space-y-3">
                  {activeWalk.path.map((p) => renderQuestionCard(p.question))}
                  {activeWalk.current && renderQuestionCard(activeWalk.current)}

                  {activeWalk.complete &&
                    activeWalk.terminal &&
                    (() => {
                      const tier = mapUrgencyToCareTier(activeWalk.terminal);
                      return (
                        <div
                          role="status"
                          className={`rounded-lg border p-4 flex items-start gap-3 ${
                            tier === "red"
                              ? "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
                              : tier === "amber"
                                ? "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
                                : "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                          }`}
                        >
                          <CircleCheck
                            className="w-5 h-5 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-xs font-semibold">
                              {t.triage.categoryOutcomePrefix}{" "}
                              {localizeUrgencyLabel(activeWalk.terminal, lang)}
                            </p>
                            <p className="text-xs mt-0.5">
                              {t.triage.categoryOutcomeHint}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                </div>
              ) : (
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-8 text-center">
                  <Stethoscope
                    className="w-8 h-8 text-[#64748B] mx-auto mb-2.5"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-[#475569]">
                    {t.triage.selectCategoryPrompt}
                  </p>
                  <p className="text-xs text-[#64748B] mt-1">
                    {t.triage.selectCategorySub}
                  </p>
                </div>
              ))}

            {visibleClusters.length > 0 && !isStep4Complete() && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3.5 flex items-start gap-2.5">
                <CircleAlert
                  className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs text-[#92400E] leading-relaxed">
                  {t.triage.incompleteReminder}
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 5: 3-Tier Care Card + Anonymous Shareable Summary */}
        {step === 5 &&
          finalResult &&
          (() => {
            const tier = mapUrgencyToCareTier(finalResult.urgency as Urgency);
            const care = t.triage.careCard;

            // AA-verified headers: Red 4.83:1, Amber (#B45309) 5.02:1, Green 5.02:1
            const headerBg =
              tier === "red"
                ? "bg-[#DC2626]"
                : tier === "amber"
                  ? "bg-[#B45309]"
                  : "bg-[#15803D]";
            const cardBorder =
              tier === "red"
                ? "border-[#FECACA]"
                : tier === "amber"
                  ? "border-[#FDE68A]"
                  : "border-[#BBF7D0]";
            const cardSurface =
              tier === "red"
                ? "bg-[#FEF2F2]/40"
                : tier === "amber"
                  ? "bg-[#FFFBEB]/40"
                  : "bg-[#F0FDF4]/40";
            const careTitle =
              tier === "red"
                ? care.redHeader
                : tier === "amber"
                  ? care.amberHeader
                  : care.greenHeader;
            const careSubtitle =
              tier === "red"
                ? care.redSub
                : tier === "amber"
                  ? care.amberSub
                  : care.greenSub;

            return (
              <div className="space-y-5">
                {/* 3-Tier Clinical Care Card */}
                <section
                  aria-label="Triage Care Card"
                  className={`rounded-xl border-2 ${cardBorder} ${cardSurface} overflow-hidden`}
                >
                  <div className={`${headerBg} px-5 py-4 text-white`}>
                    <div className="flex items-start gap-3">
                      {tier === "red" ? (
                        <CircleAlert
                          className="w-6 h-6 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      ) : tier === "amber" ? (
                        <AlertTriangle
                          className="w-6 h-6 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <CircleCheck
                          className="w-6 h-6 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                      <div className="space-y-0.5">
                        <h2
                          ref={stepHeadingRef}
                          tabIndex={-1}
                          className="text-base font-bold leading-snug focus:outline-none"
                        >
                          {careTitle}
                        </h2>
                        <p className="text-xs text-white">{careSubtitle}</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-5 space-y-4">
                    {/* Immediate Emergency 1-tap Call CTA for Red Tier */}
                    {tier === "red" && (
                      <div className="no-print space-y-2.5">
                        <a
                          href={`tel:${NATIONAL_EMERGENCY_NUMBER}`}
                          className="w-full min-h-[52px] px-4 py-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors duration-150"
                        >
                          <Phone className="w-5 h-5" aria-hidden="true" />
                          <span>{care.call911Cta}</span>
                        </a>
                        <button
                          type="button"
                          onClick={onEmergency}
                          className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] font-semibold text-xs flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                        >
                          <Phone className="w-4 h-4" aria-hidden="true" />
                          <span>{care.openHotlinesCta}</span>
                        </button>
                      </div>
                    )}

                    {/* Amber Tier 1-tap Health Station Contacts CTA */}
                    {tier === "amber" && onContacts && (
                      <div className="no-print">
                        <button
                          type="button"
                          onClick={onContacts}
                          className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                        >
                          <MapPin className="w-4 h-4" aria-hidden="true" />
                          <span>{care.viewStationsCta}</span>
                        </button>
                      </div>
                    )}

                    {/* Clinical guidance from active triage protocol */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#0F172A]">
                          {care.whatToDo}
                        </h3>
                        {finalResult.timeframe && (
                          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569]">
                            {finalResult.timeframe}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
                        {finalResult.defaultAction}
                      </p>
                    </div>

                    {/* Green Tier Do / Avoid Self-Care Checklist + Direct Contacts CTA */}
                    {tier === "green" && (
                      <div className="grid grid-cols-1 gap-3 pt-3 border-t border-[#E2E8F0]">
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-[#15803D]">
                            {care.doHeading}
                          </p>
                          <ul className="space-y-1.5">
                            {care.homeCareDos.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2 text-xs text-[#475569] leading-relaxed"
                              >
                                <Check
                                  className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
                          <p className="text-xs font-semibold text-[#B91C1C]">
                            {care.dontHeading}
                          </p>
                          <ul className="space-y-1.5">
                            {care.homeCareDonts.map((item) => (
                              <li
                                key={item}
                                className="flex items-start gap-2 text-xs text-[#475569] leading-relaxed"
                              >
                                <X
                                  className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {onContacts && (
                          <div className="no-print pt-2">
                            <button
                              type="button"
                              onClick={onContacts}
                              className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F766E] font-semibold text-xs flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer"
                            >
                              <MapPin className="w-4 h-4" aria-hidden="true" />
                              <span>{care.viewLocalContactsCta}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Checked Red Flags */}
                    {flaggedRedFlagNames.length > 0 && (
                      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3.5 space-y-2">
                        <p className="text-xs font-semibold text-[#B91C1C]">
                          {care.redFlagsDetected}
                        </p>
                        <ul className="space-y-1.5">
                          {flaggedRedFlagNames.map((symptom) => (
                            <li
                              key={symptom}
                              className="flex items-start gap-2 text-xs text-[#991B1B]"
                            >
                              <XCircle
                                className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span>{symptom}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Escalation Warning Strip */}
                    <div className="pt-3 border-t border-[#E2E8F0] space-y-1">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        {care.escalationHeading}
                      </p>
                      <p className="text-xs text-[#475569] leading-relaxed whitespace-pre-line">
                        {finalResult.escalationNote}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Anonymous Shareable Health Summary Card */}
                <section
                  id="triage-summary-print"
                  aria-label={t.triage.summary.title}
                  className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold text-[#0F172A]">
                        {t.triage.summary.title}
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        {t.triage.summary.subtitle}
                      </p>
                    </div>
                    <ShieldCheck
                      className="w-4 h-4 text-[#0F766E] shrink-0"
                      aria-hidden="true"
                    />
                  </div>

                  <dl className="divide-y divide-[#E2E8F0] text-xs px-4">
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#64748B]">
                        {t.triage.summary.timestampLabel}
                      </dt>
                      <dd className="font-mono text-[#0F172A] text-right">
                        {formattedTimestamp}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#64748B]">
                        {t.triage.summary.tierLabel}
                      </dt>
                      <dd className="font-semibold text-[#0F172A] text-right">
                        {localizeUrgencyLabel(
                          finalResult.urgency as Urgency,
                          lang,
                        )}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#64748B]">
                        {t.triage.summary.ageLabel}
                      </dt>
                      <dd className="text-[#0F172A] text-right">
                        {selectedAgeLabel ?? t.triage.summary.none}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#64748B]">
                        {t.triage.summary.userTypeLabel}
                      </dt>
                      <dd className="text-[#0F172A] text-right">
                        {selectedUserTypeLabel ?? t.triage.summary.none}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-start justify-between gap-3">
                      <dt className="text-[#64748B] shrink-0">
                        {t.triage.summary.clustersLabel}
                      </dt>
                      <dd className="text-[#0F172A] text-right">
                        {screenedClusterNames.length > 0
                          ? screenedClusterNames.join(", ")
                          : t.triage.summary.none}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-start justify-between gap-3">
                      <dt className="text-[#64748B] shrink-0">
                        {t.triage.summary.redFlagsLabel}
                      </dt>
                      <dd className="text-[#0F172A] text-right">
                        {flaggedRedFlagNames.length > 0
                          ? `${flaggedRedFlagNames.length} (${flaggedRedFlagNames.join(", ")})`
                          : t.triage.summary.none}
                      </dd>
                    </div>
                    <div className="py-2.5 space-y-1">
                      <dt className="text-[#64748B]">
                        {t.triage.summary.actionLabel}
                      </dt>
                      <dd className="text-[#475569] leading-relaxed">
                        {finalResult.defaultAction}
                      </dd>
                    </div>
                  </dl>

                  <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-1">
                    <p className="text-xs font-sans text-[#475569]">
                      {t.triage.summary.raNotice}
                    </p>
                    <p className="text-xs font-sans text-[#64748B]">
                      {wasLoggedOffline
                        ? t.triage.summary.outboxQueuedNote
                        : t.triage.summary.outboxSyncedNote}
                    </p>
                  </div>

                  {/* Copy & Print/PDF actions */}
                  <div className="no-print p-3 border-t border-[#E2E8F0] grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopySummary()}
                      className="min-h-[48px] px-3 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                    >
                      {copied ? (
                        <Check
                          className="w-4 h-4 text-[#15803D]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy
                          className="w-4 h-4 text-[#0F766E]"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {copied ? t.common.copied : t.common.copySummary}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[48px] px-3 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                    >
                      <Printer
                        className="w-4 h-4 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <span>{t.common.printPdf}</span>
                    </button>
                  </div>
                </section>

                {/* Bottom Navigation Actions */}
                <div className="no-print grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={restartTriage}
                    className="min-h-[48px] px-3 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <RotateCcw
                      className="w-4 h-4 text-[#475569]"
                      aria-hidden="true"
                    />
                    <span>{t.triage.startNew}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBack}
                    className="min-h-[48px] px-3 rounded-lg bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
                  >
                    <Home
                      className="w-4 h-4 text-[#475569]"
                      aria-hidden="true"
                    />
                    <span>{t.triage.goHome}</span>
                  </button>
                </div>

                <MedicalDisclaimer compact />
              </div>
            );
          })()}
      </div>

      {/* Bottom Sticky Action Bar (Steps 1–4 only, safe-area padded) */}
      {step < 5 && (
        <div className="no-print shrink-0 border-t border-[#E2E8F0] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext()}
            className={`w-full min-h-[50px] px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-150 ${
              step === 3 && checkedFlags.size > 0
                ? "bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer"
                : canNext()
                  ? "bg-[#0F766E] hover:bg-[#115E59] text-white cursor-pointer"
                  : "bg-[#E2E8F0] text-[#475569] cursor-not-allowed"
            }`}
          >
            {step === 3 && checkedFlags.size > 0 ? (
              <>
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span>{t.triage.viewEmergencyResult}</span>
              </>
            ) : step === 4 ? (
              <span>{t.triage.getResult}</span>
            ) : (
              <>
                <span>{t.common.next}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
