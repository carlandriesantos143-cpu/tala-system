import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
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

export function TriagePage() {
  const { user, role, isDemoMode } = useAuth();
  const canEdit = canEditTriageConfig(role);
  const [activeStep, setActiveStep] = useState(1);
  const [data, setData] = useState<TriageFlowData>(initialData);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [expandedPreviewCluster, setExpandedPreviewCluster] = useState<number | null>(
    initialData.symptomClusters[0]?.id ?? null,
  );

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        setIsLoading(true);
        if (isDemoMode) {
          const demoCfg = demoSandbox.getTriageConfig();
          setData(demoCfg);
          setExpandedPreviewCluster(demoCfg.symptomClusters[0]?.id ?? null);
          return;
        }

        const { data: configRow, error } = await supabase
          .from('triage_config')
          .select('data')
          .limit(1)
          .maybeSingle();

        if (error) {
          throw error;
        }

        if (configRow?.data) {
          const loaded = configRow.data as TriageFlowData;
          setData(loaded);
          setExpandedPreviewCluster(loaded.symptomClusters[0]?.id ?? null);
        }
      } catch (err) {
        console.error("Error fetching triage config:", err);
      } finally {
        setIsLoading(false);
      }
    };

    void fetchConfig();
  }, [isDemoMode]);

  const issues = useMemo(() => validateTriageConfig(data), [data]);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  const handleSave = async () => {
    if (!canEdit || !user) {
      toast.error("Read-Only Preview: Super Admin approval is required to modify clinical triage rules.");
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
        toast.success("Triage configuration saved in Demo Sandbox.");
        return;
      }

      const { data: existingRow } = await supabase
        .from('triage_config')
        .select('id')
        .limit(1)
        .maybeSingle();

      if (existingRow) {
        const { error } = await supabase
          .from('triage_config')
          .update({ data: data })
          .eq('id', existingRow.id);
          
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('triage_config')
          .insert([{ data: data }]);
          
        if (error) throw error;
      }

      toast.success("Triage configuration saved successfully!");
    } catch (err) {
      console.error("Error saving triage config:", err);
      toast.error("Failed to save configuration.");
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

  const totalQuestions = data.symptomClusters.reduce((s, c) => s + c.questions.length, 0);
  const totalBranches = totalQuestions * 2;
  const nextQuestionLinks = data.symptomClusters.reduce((s, c) => s + c.questions.reduce((qs, q) => qs + (q.yesBranch.target?.type === "question" ? 1 : 0) + (q.noBranch.target?.type === "question" ? 1 : 0), 0), 0);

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
                      ? "bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]"
                      : "bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]"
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

  return (
    <div className="flex h-full overflow-hidden bg-[#F8FAFC]">
      {/* Step Sidebar */}
      <div className="w-72 shrink-0 border-r border-[#E2E8F0] bg-white flex flex-col">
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
                  onClick={() => setActiveStep(step.id)}
                  className={`w-full text-left p-3.5 rounded-xl transition-all cursor-pointer relative ${
                    isActive
                      ? "bg-emerald-50 border border-emerald-200"
                      : "hover:bg-gray-50 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`relative w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? "bg-emerald-600"
                          : isPast
                          ? "bg-emerald-100"
                          : "bg-gray-100"
                      }`}
                    >
                      {isPast && !isActive ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Icon
                          className={`w-4 h-4 ${
                            isActive
                              ? "text-white"
                              : "text-gray-500"
                          }`}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-gray-400"
                          style={{
                            fontSize: "0.6rem",
                            fontWeight: 600,
                          }}
                        >
                          STEP {step.id}
                        </span>
                      </div>
                      <p
                        className={`font-medium truncate ${
                          isActive
                            ? "text-emerald-800"
                            : "text-gray-700"
                        }`}
                        style={{ fontSize: "0.82rem" }}
                      >
                        {step.label}
                      </p>
                      <p
                        className="text-gray-400 mt-0.5"
                        style={{ fontSize: "0.65rem" }}
                      >
                        {stepStats[step.id]}
                      </p>
                    </div>
                  </div>

                  {/* Connector line */}
                  {idx < steps.length - 1 && (
                    <div
                      className={`absolute left-[2.05rem] top-[3.5rem] w-0.5 h-3 rounded-full ${
                        activeStep > step.id
                          ? "bg-emerald-300"
                          : "bg-gray-200"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Flow summary */}
        <div className="p-4 mx-3 mb-4 bg-emerald-50 rounded-xl">
          <p
            className="text-emerald-800 font-medium"
            style={{ fontSize: "0.78rem" }}
          >
            Flow Summary
          </p>
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-emerald-600" style={{ fontSize: "0.7rem" }}>Age Groups</span>
              <span className="text-emerald-800 font-semibold" style={{ fontSize: "0.7rem" }}>{data.ageGroups.filter((g) => g.enabled).length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-600" style={{ fontSize: "0.7rem" }}>Red Flags</span>
              <span className="text-emerald-800 font-semibold" style={{ fontSize: "0.7rem" }}>{data.redFlags.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-600" style={{ fontSize: "0.7rem" }}>Questions</span>
              <span className="text-emerald-800 font-semibold" style={{ fontSize: "0.7rem" }}>{totalQuestions}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-600" style={{ fontSize: "0.7rem" }}>Branch Paths</span>
              <span className="text-emerald-800 font-semibold" style={{ fontSize: "0.7rem" }}>{totalBranches}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-600" style={{ fontSize: "0.7rem" }}>Question Links</span>
              <span className="text-emerald-800 font-semibold" style={{ fontSize: "0.7rem" }}>{nextQuestionLinks}</span>
            </div>
          </div>
        </div>

        {/* Validation checks */}
        <div
          className={`p-4 mx-3 mb-4 rounded-xl border ${
            errors.length > 0
              ? "bg-red-50 border-red-200"
              : warnings.length > 0
              ? "bg-amber-50 border-amber-200"
              : "bg-emerald-50 border-emerald-100"
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            {errors.length > 0 ? (
              <ShieldAlert className="w-4 h-4 text-red-600" />
            ) : warnings.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            <p
              className={`font-medium ${
                errors.length > 0
                  ? "text-red-800"
                  : warnings.length > 0
                  ? "text-amber-800"
                  : "text-emerald-800"
              }`}
              style={{ fontSize: "0.78rem" }}
            >
              Checks
            </p>
            {issues.length > 0 && (
              <span
                className="ml-auto text-gray-500"
                style={{ fontSize: "0.65rem" }}
              >
                {errors.length > 0 && `${errors.length} error`}
                {errors.length > 0 && warnings.length > 0 && " · "}
                {warnings.length > 0 && `${warnings.length} warning`}
              </span>
            )}
          </div>

          {issues.length === 0 ? (
            <p className="text-[#15803D]" style={{ fontSize: "0.72rem" }}>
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
                  title={issue.step ? `Pumunta sa Step ${issue.step}` : undefined}
                >
                  <span
                    className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                      issue.level === "error" ? "bg-red-500" : "bg-amber-500"
                    }`}
                  />
                  <span
                    className={
                      issue.level === "error" ? "text-red-700" : "text-amber-700"
                    }
                    style={{ fontSize: "0.68rem", lineHeight: 1.35 }}
                  >
                    {issue.message}
                  </span>
                </button>
              ))}
            </div>
          )}
          {errors.length > 0 && (
            <p className="text-[#DC2626] mt-2" style={{ fontSize: "0.68rem" }}>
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
            className="px-8 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center gap-2.5 shrink-0"
          >
            <Lock className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
            <p className="text-xs text-[#92400E]">
              <strong className="font-semibold text-[#0F172A]">
                Read-Only Preview
              </strong>{" "}
              · Super Admin approval is required to modify clinical triage rules.
            </p>
          </div>
        )}

        {/* Step Header */}
        <div className="px-8 py-5 bg-white border-b border-gray-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-100 p-2.5 rounded-xl">
              {(() => {
                const s = steps.find((s) => s.id === activeStep)!;
                const Icon = s.icon;
                return <Icon className="w-5 h-5 text-emerald-600" />;
              })()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="text-gray-400"
                  style={{ fontSize: "0.7rem", fontWeight: 600 }}
                >
                  STEP {activeStep} OF 5
                </span>
              </div>
              <h3
                className="text-gray-800 font-semibold"
                style={{ fontSize: "1.05rem" }}
              >
                {steps.find((s) => s.id === activeStep)?.label}
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeStep > 1 && (
              <button
                onClick={() => setActiveStep(activeStep - 1)}
                className="px-4 py-2 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
                style={{ fontSize: "0.85rem" }}
              >
                Previous
              </button>
            )}
            
            {activeStep < 5 ? (
              <button
                type="button"
                onClick={() => setActiveStep(activeStep + 1)}
                className="px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
              >
                Next Step
              </button>
            ) : (
              /* Save Configuration (Super Admin only) */
              <button
                type="button"
                onClick={handleSave}
                disabled={!canEdit || isSaving || errors.length > 0}
                title={
                  !canEdit
                    ? "Super Admin approval is required to modify clinical triage rules"
                    : errors.length > 0
                      ? "Resolve validation errors before saving"
                      : undefined
                }
                className="flex items-center gap-2 px-4 py-2 bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ fontSize: "0.85rem" }}
              >
                {!canEdit ? (
                  <Lock className="w-4 h-4" />
                ) : isSaving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {!canEdit
                  ? "Super Admin Only"
                  : isSaving
                    ? "Saving..."
                    : "Save Configuration"}
              </button>
            )}
          </div>
        </div>

        {/* Step progress bar */}
        <div className="px-8 pt-4 shrink-0">
          <div className="flex gap-1.5">
            {steps.map((step) => (
              <div
                key={step.id}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  step.id <= activeStep
                    ? "bg-emerald-500"
                    : "bg-gray-200"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step content */}
        <div className="flex-1 overflow-auto px-8 py-6">
          {renderStep()}
        </div>
      </div>
    </div>
  );
}