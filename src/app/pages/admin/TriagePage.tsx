import { useState, useEffect, useMemo, useCallback } from "react";
import { useOutletContext } from "react-router";
import { supabase } from "@/app/utils/supabase/client";
import type { AdminOutletContext } from "@/app/components/layout/AdminLayout";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { refreshResidentCacheInBackground } from "@/app/services/syncService";
import { canEditTriageConfig } from "@/app/utils/permissions";
import { toast } from "sonner";
import {
  ShieldCheck,
  Users,
  AlertCircle,
  Layers,
  Settings2,
  Activity,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  Lock,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Save,
} from "lucide-react";
import type { TriageFlowData } from "../../triage/types";
import { urgencyConfig } from "../../triage/types";
import { validateTriageConfig } from "../../triage/validation";
import { initialData } from "../../triage/initialData";
import { StepDisclaimer } from "../../triage/steps/StepDisclaimer";
import { StepPatientContext } from "../../triage/steps/StepPatientContext";
import { StepRedFlags } from "../../triage/steps/StepRedFlags";
import { StepSymptomClusters } from "../../triage/steps/StepSymptomClusters";
import { StepResultConfig } from "../../triage/steps/StepResultConfig";

const steps = [
  { id: 1, label: "Disclaimer", icon: ShieldCheck, description: "Opening message" },
  { id: 2, label: "Patient Context", icon: Users, description: "Age groups & user types" },
  { id: 3, label: "Red Flags", icon: AlertCircle, description: "Emergency symptoms" },
  { id: 4, label: "Symptom Clusters", icon: Layers, description: "Categories & questions" },
  { id: 5, label: "Results", icon: Settings2, description: "Outcome instructions" },
];

interface TriagePageProps {
  onDirtyChange?: (dirty: boolean) => void;
}

export function TriagePage({ onDirtyChange }: TriagePageProps) {
  const outletCtx = useOutletContext<AdminOutletContext | null>();
  const { user, role, isDemoMode } = useAuth();
  const canEdit = canEditTriageConfig(role);
  const [activeStep, setActiveStep] = useState(1);
  const [data, setData] = useState<TriageFlowData>(initialData);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialData),
  );
  const [configRowId, setConfigRowId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [expandedPreviewCluster, setExpandedPreviewCluster] = useState<number | null>(
    initialData.symptomClusters[0]?.id ?? null,
  );

  const fetchConfig = useCallback(async () => {
    try {
      setIsLoading(true);
      setFetchError(null);

      if (isDemoMode) {
        const demoCfg = demoSandbox.getTriageConfig();
        setData(demoCfg);
        setSavedSnapshot(JSON.stringify(demoCfg));
        setConfigRowId("seed-triage-default");
        setExpandedPreviewCluster(demoCfg.symptomClusters[0]?.id ?? null);
        return;
      }

      const { data: configRow, error } = await supabase
        .from("triage_config")
        .select("id, data, updated_at")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (configRow?.data) {
        const loaded = configRow.data as TriageFlowData;
        setData(loaded);
        setSavedSnapshot(JSON.stringify(loaded));
        setConfigRowId(String(configRow.id));
        setExpandedPreviewCluster(loaded.symptomClusters[0]?.id ?? null);
      } else {
        setData(initialData);
        setSavedSnapshot(JSON.stringify(initialData));
        setConfigRowId(null);
        setExpandedPreviewCluster(initialData.symptomClusters[0]?.id ?? null);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to load triage configuration from server.";
      console.error("Error fetching triage config:", err);
      setFetchError(msg);
      toast.error(`Failed to load triage configuration: ${msg}`);
    } finally {
      setIsLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    void fetchConfig();
  }, [fetchConfig]);

  const isDirty = useMemo(
    () =>
      canEdit &&
      !isLoading &&
      !fetchError &&
      JSON.stringify(data) !== savedSnapshot,
    [canEdit, isLoading, fetchError, data, savedSnapshot],
  );

  useEffect(() => {
    onDirtyChange?.(isDirty);
    outletCtx?.setHasUnsavedTriage(isDirty);
    return () => {
      onDirtyChange?.(false);
      outletCtx?.setHasUnsavedTriage(false);
    };
  }, [isDirty, onDirtyChange, outletCtx]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const issues = useMemo(() => validateTriageConfig(data), [data]);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  const handleDiscard = () => {
    try {
      const restored = JSON.parse(savedSnapshot) as TriageFlowData;
      setData(restored);
      toast.success("Unsaved triage changes discarded.");
    } catch {
      void fetchConfig();
    }
  };

  const handleSave = async () => {
    if (!canEdit || !user) {
      toast.error(
        "Read-Only Preview: Super Admin approval is required to modify clinical triage rules.",
      );
      return;
    }
    if (fetchError) {
      toast.error(
        "Retry loading the current triage configuration before saving so live rules are not overwritten.",
      );
      return;
    }
    if (errors.length > 0) {
      toast.error(
        `Fix ${errors.length} validation error${errors.length > 1 ? "s" : ""} before saving (see Checks in sidebar).`,
      );
      return;
    }

    setIsSaving(true);
    try {
      if (isDemoMode) {
        demoSandbox.saveTriageConfig(data, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        setSavedSnapshot(JSON.stringify(data));
        toast.success("Triage configuration saved in Demo Sandbox.");
        return;
      }

      const nowIso = new Date().toISOString();
      let targetRowId = configRowId;

      if (!targetRowId) {
        const { data: latestRow, error: lookupError } = await supabase
          .from("triage_config")
          .select("id")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (lookupError) throw lookupError;
        targetRowId = latestRow ? String(latestRow.id) : null;
      }

      if (targetRowId) {
        const { data: updatedRows, error } = await supabase
          .from("triage_config")
          .update({ data, updated_at: nowIso })
          .eq("id", targetRowId)
          .select("id");

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            "Save was rejected by database permissions or the configuration row no longer exists.",
          );
        }
        setConfigRowId(String(updatedRows[0].id));
      } else {
        const { data: insertedRows, error } = await supabase
          .from("triage_config")
          .insert([{ data, updated_at: nowIso }])
          .select("id");

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error("Insert was rejected by database permissions.");
        }
        setConfigRowId(String(insertedRows[0].id));
      }

      setSavedSnapshot(JSON.stringify(data));
      refreshResidentCacheInBackground();
      toast.success("Triage configuration saved successfully!");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to save configuration.";
      console.error("Error saving triage config:", err);
      toast.error(`Failed to save configuration: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  const stepStats: Record<number, string> = {
    1: data.disclaimer ? "Configured" : "Not set",
    2: `${data.ageGroups.length} groups · ${data.userTypes.length} types`,
    3: `${data.redFlags.length} flags`,
    4: `${data.symptomClusters.length} categories · ${data.symptomClusters.reduce((sum, c) => sum + c.questions.length, 0)} questions`,
    5: `${data.resultConfigs.length} levels`,
  };

  const totalQuestions = data.symptomClusters.reduce(
    (s, c) => s + c.questions.length,
    0,
  );
  const totalBranches = totalQuestions * 2;
  const nextQuestionLinks = data.symptomClusters.reduce(
    (s, c) =>
      s +
      c.questions.reduce(
        (qs, q) =>
          qs +
          (q.yesBranch.target?.type === "question" ? 1 : 0) +
          (q.noBranch.target?.type === "question" ? 1 : 0),
        0,
      ),
    0,
  );

  const renderReadOnlyStep = () => {
    switch (activeStep) {
      case 1:
        return (
          <div className="max-w-3xl bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              Opening Clinical Disclaimer
            </h4>
            <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
              {data.disclaimer || "No disclaimer configured."}
            </p>
          </div>
        );
      case 2:
        return (
          <div className="max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <h4 className="text-sm font-semibold text-[#0F172A]">
                  Age Groups ({data.ageGroups.length})
                </h4>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {data.ageGroups.map((ag) => (
                  <div
                    key={ag.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#0F172A]">
                        {ag.label}
                      </p>
                      <p className="text-xs text-[#64748B]">{ag.rangeDesc}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium ${
                        ag.enabled
                          ? "bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]"
                          : "bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]"
                      }`}
                    >
                      {ag.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <h4 className="text-sm font-semibold text-[#0F172A]">
                  User Types ({data.userTypes.length})
                </h4>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {data.userTypes.map((ut) => (
                  <div
                    key={ut.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#0F172A]">
                        {ut.label}
                      </p>
                      <p className="text-xs text-[#64748B]">{ut.description}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-medium shrink-0 ${
                        ut.enabled
                          ? "bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]"
                          : "bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]"
                      }`}
                    >
                      {ut.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      case 3:
        return (
          <div className="max-w-4xl bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
            {data.redFlags.map((rf) => (
              <div key={rf.id} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {rf.symptom}
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {rf.instruction}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-semibold shrink-0 ${
                    rf.severity === "Critical"
                      ? "bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]"
                      : "bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]"
                  }`}
                >
                  {rf.severity}
                </span>
              </div>
            ))}
          </div>
        );
      case 4:
        return (
          <div className="max-w-4xl space-y-3">
            {data.symptomClusters.map((cluster) => {
              const isOpen = expandedPreviewCluster === cluster.id;
              return (
                <div
                  key={cluster.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPreviewCluster(isOpen ? null : cluster.id)
                    }
                    className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {cluster.name}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {cluster.description} · {cluster.questions.length} question
                        {cluster.questions.length === 1 ? "" : "s"}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#64748B]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#E2E8F0] divide-y divide-[#E2E8F0]">
                      {cluster.questions.map((q) => (
                        <div key={q.id} className="p-4 space-y-2.5 bg-[#F8FAFC]/50">
                          <p className="text-sm font-medium text-[#0F172A]">
                            <span className="font-mono text-xs text-[#64748B] mr-2">
                              Q{q.id}
                            </span>
                            {q.question}
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-1">
                              <span className="font-semibold text-[#0F172A]">
                                Yes: {q.yesBranch.label} ({q.yesBranch.urgency})
                              </span>
                              <p className="text-[#475569]">{q.yesBranch.action}</p>
                            </div>
                            <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] space-y-1">
                              <span className="font-semibold text-[#0F172A]">
                                No: {q.noBranch.label} ({q.noBranch.urgency})
                              </span>
                              <p className="text-[#475569]">{q.noBranch.action}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      case 5:
        return (
          <div className="max-w-4xl space-y-3">
            {data.resultConfigs.map((rc) => {
              const cfg = urgencyConfig[rc.urgency];
              return (
                <div
                  key={rc.urgency}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-[#0F172A]">
                      {rc.title}
                    </h4>
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs font-semibold ${cfg.bg} ${cfg.text} border ${cfg.border}`}
                    >
                      {rc.urgency}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569]">{rc.description}</p>
                  <div className="pt-2 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#0F172A]">Recommended Action</p>
                      <p className="text-[#475569] mt-0.5">{rc.defaultAction}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-[#0F172A]">Escalation Note</p>
                      <p className="text-[#475569] mt-0.5">{rc.escalationNote}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      default:
        return null;
    }
  };

  const renderStep = () => {
    if (!canEdit) return renderReadOnlyStep();
    switch (activeStep) {
      case 1:
        return (
          <StepDisclaimer
            disclaimer={data.disclaimer}
            onChange={(text) => setData({ ...data, disclaimer: text })}
          />
        );
      case 2:
        return (
          <StepPatientContext
            ageGroups={data.ageGroups}
            userTypes={data.userTypes}
            onChangeAgeGroups={(g) => setData({ ...data, ageGroups: g })}
            onChangeUserTypes={(t) => setData({ ...data, userTypes: t })}
          />
        );
      case 3:
        return (
          <StepRedFlags
            redFlags={data.redFlags}
            onChange={(flags) => setData({ ...data, redFlags: flags })}
          />
        );
      case 4:
        return (
          <StepSymptomClusters
            clusters={data.symptomClusters}
            ageGroups={data.ageGroups}
            onChange={(clusters) => setData({ ...data, symptomClusters: clusters })}
          />
        );
      case 5:
        return (
          <StepResultConfig
            configs={data.resultConfigs}
            onChange={(configs) => setData({ ...data, resultConfigs: configs })}
          />
        );
      default:
        return null;
    }
  };

  const saveDisabled =
    !canEdit || isLoading || isSaving || errors.length > 0 || Boolean(fetchError);

  return (
    <div className="flex flex-col xl:flex-row h-full overflow-hidden bg-[#F8FAFC]">
      {/* Compact Horizontal Step Bar (< 1280px tablet & narrow screens) */}
      <div className="xl:hidden bg-white border-b border-[#E2E8F0] px-4 py-2 shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
          {steps.map((step) => {
            const Icon = step.icon;
            const isActive = activeStep === step.id;
            return (
              <button
                key={step.id}
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => setActiveStep(step.id)}
                className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
                  isActive
                    ? "bg-[#F0FDFA] border-[#0F766E] text-[#0F766E] font-semibold"
                    : "bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px]">{step.id}.</span>
                <span>{step.label}</span>
              </button>
            );
          })}

          {issues.length > 0 && (
            <span
              className={`ml-auto px-2.5 py-1.5 rounded-lg border font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                errors.length > 0
                  ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                  : "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
              }`}
            >
              {errors.length > 0 && `${errors.length} err`}
              {errors.length > 0 && warnings.length > 0 && " · "}
              {warnings.length > 0 && `${warnings.length} warn`}
            </span>
          )}
        </div>
      </div>

      {/* Full Step Sidebar (>= 1280px desktop) */}
      <div className="hidden xl:flex w-72 shrink-0 border-r border-[#E2E8F0] bg-white flex-col">
        <div className="p-5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5 mb-1">
            <Activity className="w-5 h-5 text-[#0F766E]" />
            <h3 className="text-[#0F172A] font-semibold text-sm">
              Triage Flow Editor
            </h3>
          </div>
          <p className="text-[#64748B] mt-1 text-xs">
            Configure each step of the triage process
          </p>
        </div>

        {/* Step progress */}
        <div className="flex-1 overflow-auto p-3">
          <div className="space-y-1">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              const isActive = activeStep === step.id;
              const isPast = activeStep > step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className={`w-full text-left p-3.5 rounded-xl transition-colors duration-150 cursor-pointer relative ${
                    isActive
                      ? "bg-[#F0FDFA] border border-[#CCFBF1]"
                      : "hover:bg-[#F8FAFC] border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`relative w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? "bg-[#0F766E]"
                          : isPast
                          ? "bg-[#F0FDF4] border border-[#BBF7D0]"
                          : "bg-[#F8FAFC] border border-[#E2E8F0]"
                      }`}
                    >
                      {isPast && !isActive ? (
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                      ) : (
                        <Icon
                          className={`w-4 h-4 ${
                            isActive ? "text-white" : "text-[#64748B]"
                          }`}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[#64748B] font-mono text-[10px] font-semibold">
                          Step {step.id}
                        </span>
                      </div>
                      <p
                        className={`font-medium truncate text-xs ${
                          isActive ? "text-[#0F766E]" : "text-[#0F172A]"
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-[#64748B] mt-0.5 text-[11px]">
                        {stepStats[step.id]}
                      </p>
                    </div>
                  </div>

                  {/* Connector line */}
                  {idx < steps.length - 1 && (
                    <div
                      className={`absolute left-[2.05rem] top-[3.5rem] w-0.5 h-3 rounded-full ${
                        activeStep > step.id ? "bg-[#0F766E]/40" : "bg-[#E2E8F0]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Flow summary */}
        <div className="p-4 mx-3 mb-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
          <p className="text-[#0F172A] font-semibold text-xs">Flow Summary</p>
          <div className="mt-2 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Age Groups</span>
              <span className="text-[#0F172A] font-mono font-semibold">
                {data.ageGroups.filter((g) => g.enabled).length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Red Flags</span>
              <span className="text-[#0F172A] font-mono font-semibold">
                {data.redFlags.length}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Questions</span>
              <span className="text-[#0F172A] font-mono font-semibold">
                {totalQuestions}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Branch Paths</span>
              <span className="text-[#0F172A] font-mono font-semibold">
                {totalBranches}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Question Links</span>
              <span className="text-[#0F172A] font-mono font-semibold">
                {nextQuestionLinks}
              </span>
            </div>
          </div>
        </div>

        {/* Validation checks */}
        <div
          className={`p-4 mx-3 mb-4 rounded-xl border ${
            errors.length > 0
              ? "bg-[#FEF2F2] border-[#FECACA]"
              : warnings.length > 0
              ? "bg-[#FFFBEB] border-[#FDE68A]"
              : "bg-[#F0FDF4] border-[#BBF7D0]"
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            {errors.length > 0 ? (
              <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
            ) : warnings.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
            )}
            <p
              className={`font-semibold text-xs ${
                errors.length > 0
                  ? "text-[#B91C1C]"
                  : warnings.length > 0
                  ? "text-[#92400E]"
                  : "text-[#15803D]"
              }`}
            >
              Checks
            </p>
            {issues.length > 0 && (
              <span className="ml-auto text-[#64748B] font-mono text-[10px]">
                {errors.length > 0 && `${errors.length} err`}
                {errors.length > 0 && warnings.length > 0 && " · "}
                {warnings.length > 0 && `${warnings.length} warn`}
              </span>
            )}
          </div>

          {issues.length === 0 ? (
            <p className="text-[#15803D] text-[11px]">
              Ready to save. No validation issues found.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-auto">
              {issues.map((issue, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => issue.step && setActiveStep(issue.step)}
                  className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-white/60 cursor-pointer transition-colors"
                  title={issue.step ? `Go to Step ${issue.step}` : undefined}
                >
                  <span
                    className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                      issue.level === "error" ? "bg-[#DC2626]" : "bg-[#D97706]"
                    }`}
                  />
                  <span
                    className={`text-[11px] leading-snug ${
                      issue.level === "error" ? "text-[#B91C1C]" : "text-[#92400E]"
                    }`}
                  >
                    {issue.message}
                  </span>
                </button>
              ))}
            </div>
          )}
          {errors.length > 0 && (
            <p className="text-[#B91C1C] mt-2 text-[11px] font-medium">
              Resolve all validation errors before saving.
            </p>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!canEdit && (
          <div
            role="status"
            className="px-4 sm:px-6 lg:px-8 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center gap-2.5 shrink-0"
          >
            <Lock className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
            <p className="text-xs text-[#92400E]">
              <strong className="font-semibold text-[#0F172A]">
                Read-Only Preview
              </strong>{" "}
              · Super Admin approval is required to modify clinical triage rules.
            </p>
          </div>
        )}

        {fetchError && (
          <div
            role="alert"
            className="px-4 sm:px-6 lg:px-8 py-3 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-center gap-2.5 text-xs text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-semibold">
                  Could not load live triage configuration:
                </strong>{" "}
                {fetchError}. Saving is disabled to protect live data.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void fetchConfig()}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] hover:border-[#DC2626] text-[#B91C1C] text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry Load
            </button>
          </div>
        )}

        {/* Persistent Step Header & Save Controls (Steps 1–5) */}
        <div className="px-4 sm:px-6 lg:px-8 py-3.5 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 rounded-lg">
              {(() => {
                const s = steps.find((st) => st.id === activeStep)!;
                const Icon = s.icon;
                return <Icon className="w-5 h-5 text-[#0F766E]" aria-hidden="true" />;
              })()}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[#64748B] font-mono text-[11px] font-medium">
                  Step {activeStep} of 5
                </span>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px] font-semibold">
                    Unsaved changes
                  </span>
                )}
              </div>
              <h2 className="text-[#0F172A] font-semibold text-base">
                {steps.find((s) => s.id === activeStep)?.label}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeStep > 1 && (
              <button
                type="button"
                onClick={() => setActiveStep(activeStep - 1)}
                className="min-h-[44px] px-3.5 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-xs font-medium"
              >
                Previous
              </button>
            )}

            {activeStep < 5 && (
              <button
                type="button"
                onClick={() => setActiveStep(activeStep + 1)}
                className="min-h-[44px] px-3.5 py-2 bg-white border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:border-[#0F766E] transition-colors cursor-pointer text-xs font-medium"
              >
                Next Step
              </button>
            )}

            {canEdit && isDirty && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleDiscard}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#B91C1C] hover:border-[#FECACA] rounded-lg transition-colors cursor-pointer text-xs font-medium disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Discard
              </button>
            )}

            {/* Persistent Save Configuration button across ALL Steps 1–5 */}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saveDisabled}
              title={
                !canEdit
                  ? "Super Admin approval is required to modify clinical triage rules"
                  : fetchError
                    ? "Retry loading configuration before saving"
                    : errors.length > 0
                      ? "Resolve validation errors before saving"
                      : "Save triage configuration"
              }
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold"
            >
              {!canEdit ? (
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              ) : isSaving ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {!canEdit
                ? "Super Admin Only"
                : isSaving
                  ? "Saving..."
                  : "Save Configuration"}
            </button>
          </div>
        </div>

        {/* Step progress bar */}
        <div className="px-4 sm:px-6 lg:px-8 pt-4 shrink-0">
          <div className="flex gap-1.5">
            {steps.map((step) => (
              <div
                key={step.id}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  step.id <= activeStep ? "bg-[#0F766E]" : "bg-[#E2E8F0]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step content or Loading skeleton */}
        <div className="flex-1 overflow-auto px-4 sm:px-6 lg:px-8 py-6">
          {isLoading ? (
            <div className="max-w-4xl space-y-4" aria-busy="true" aria-label="Loading triage configuration">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3 animate-pulse">
                <div className="h-4 w-48 bg-[#E2E8F0] rounded" />
                <div className="h-3 w-80 bg-[#F1F5F9] rounded" />
                <div className="h-24 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg" />
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3 animate-pulse">
                <div className="h-4 w-36 bg-[#E2E8F0] rounded" />
                <div className="h-12 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg" />
                <div className="h-12 w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg" />
              </div>
            </div>
          ) : (
            renderStep()
          )}
        </div>
      </div>
    </div>
  );
}
