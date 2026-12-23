import { useState } from "react";
import { Edit2, X, Save, AlertCircle, AlertTriangle, Info, CheckCircle, ArrowUpRight, Clock, CalendarCheck } from "lucide-react";
import type { ResultConfig, Urgency } from "../types";
import { urgencyConfig } from "../types";
import {
  FIELD_LIMITS,
  focusFirstInvalidField,
  validateResultConfigForm,
  type FieldErrors,
  type ResultConfigField,
} from "@/app/utils/adminValidation";

interface Props {
  configs: ResultConfig[];
  onChange: (configs: ResultConfig[]) => void;
}

const urgencyIcons: Record<Urgency, typeof AlertCircle> = {
  Emergency: AlertCircle,
  Urgent: AlertTriangle,
  "Semi-Urgent": Info,
  "Non-Urgent": CheckCircle,
};

const RESULT_FIELD_IDS: Record<ResultConfigField, string> = {
  title: "result-config-title",
  description: "result-config-description",
  timeframe: "result-config-timeframe",
  followUp: "result-config-followup",
  defaultAction: "result-config-default-action",
  escalationNote: "result-config-escalation-note",
};

export function StepResultConfig({ configs, onChange }: Props) {
  const [editingUrgency, setEditingUrgency] = useState<Urgency | null>(null);
  const [form, setForm] = useState({ title: "", description: "", defaultAction: "", escalationNote: "", timeframe: "", followUp: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<ResultConfigField>>({});

  const openEdit = (c: ResultConfig) => {
    setForm({ title: c.title, description: c.description, defaultAction: c.defaultAction, escalationNote: c.escalationNote, timeframe: c.timeframe || "", followUp: c.followUp || "" });
    setFieldErrors({});
    setEditingUrgency(c.urgency);
  };

  const handleSave = () => {
    if (!editingUrgency) return;
    const validation = validateResultConfigForm(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(RESULT_FIELD_IDS, validation.firstErrorField);
      return;
    }

    setFieldErrors({});
    onChange(
      configs.map((c) =>
        c.urgency === editingUrgency ? { ...c, ...validation.value } : c,
      ),
    );
    setEditingUrgency(null);
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-[#0F172A] font-semibold text-base">Result Configuration</h3>
        <p className="text-[#64748B] mt-1 text-xs">
          Configure the instructions shown for each urgency level when a triage assessment is complete.
        </p>
      </div>

      <div className="space-y-4">
        {configs.map((config) => {
          const ucfg = urgencyConfig[config.urgency];
          const Icon = urgencyIcons[config.urgency];
          const isEditing = editingUrgency === config.urgency;

          return (
            <div key={config.urgency} className={`bg-white rounded-xl border overflow-hidden ${ucfg.border}`}>
              {/* Color header bar */}
              <div className={`${ucfg.bg} px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${ucfg.border}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-1.5 rounded-lg bg-white/80 shrink-0">
                    <Icon className={`w-4 h-4 ${ucfg.text}`} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <span className={`block font-semibold text-sm ${ucfg.text}`}>{config.title}</span>
                    <span className="text-[#475569] text-xs">{config.description}</span>
                  </div>
                </div>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => openEdit(config)}
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-white border ${ucfg.border} ${ucfg.text} rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer text-xs font-medium shrink-0`}
                  >
                    <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                  </button>
                )}
              </div>

              {isEditing ? (
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSave();
                  }}
                  className="p-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="result-config-title"
                      className="block text-xs font-medium text-[#475569] mb-1.5"
                    >
                      Title <span className="text-[#DC2626]" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="result-config-title"
                      name="title"
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.resultTitle.max}
                      value={form.title}
                      onChange={(e) => {
                        setForm({ ...form, title: e.target.value });
                        if (fieldErrors.title) {
                          setFieldErrors((prev) => ({ ...prev, title: undefined }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.title)}
                      aria-describedby={
                        fieldErrors.title ? "result-config-title-error" : undefined
                      }
                      className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] transition-colors ${
                        fieldErrors.title
                          ? "border-[#DC2626] focus:border-[#DC2626]"
                          : "border-[#CBD5E1] focus:border-[#0F766E]"
                      }`}
                    />
                    {fieldErrors.title && (
                      <p
                        id="result-config-title-error"
                        role="alert"
                        className="text-xs text-[#B91C1C] mt-1.5"
                      >
                        {fieldErrors.title}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="result-config-description"
                      className="block text-xs font-medium text-[#475569] mb-1.5"
                    >
                      Description <span className="text-[#DC2626]" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="result-config-description"
                      name="description"
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.resultDescription.max}
                      value={form.description}
                      onChange={(e) => {
                        setForm({ ...form, description: e.target.value });
                        if (fieldErrors.description) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            description: undefined,
                          }));
                        }
                      }}
                      aria-invalid={Boolean(fieldErrors.description)}
                      aria-describedby={
                        fieldErrors.description
                          ? "result-config-description-error"
                          : undefined
                      }
                      className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] transition-colors ${
                        fieldErrors.description
                          ? "border-[#DC2626] focus:border-[#DC2626]"
                          : "border-[#CBD5E1] focus:border-[#0F766E]"
                      }`}
                    />
                    {fieldErrors.description && (
                      <p
                        id="result-config-description-error"
                        role="alert"
                        className="text-xs text-[#B91C1C] mt-1.5"
                      >
                        {fieldErrors.description}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="result-config-timeframe"
                        className="block text-xs font-medium text-[#475569] mb-1.5"
                      >
                        <Clock className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                        Response Timeframe{" "}
                        <span className="text-[#64748B] font-normal">(optional)</span>
                      </label>
                      <input
                        id="result-config-timeframe"
                        name="timeframe"
                        type="text"
                        maxLength={FIELD_LIMITS.resultTimeframe.max}
                        value={form.timeframe}
                        onChange={(e) => {
                          setForm({ ...form, timeframe: e.target.value });
                          if (fieldErrors.timeframe) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              timeframe: undefined,
                            }));
                          }
                        }}
                        placeholder="e.g. Within 4 hours"
                        aria-invalid={Boolean(fieldErrors.timeframe)}
                        aria-describedby={
                          fieldErrors.timeframe
                            ? "result-config-timeframe-error"
                            : undefined
                        }
                        className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                          fieldErrors.timeframe
                            ? "border-[#DC2626] focus:border-[#DC2626]"
                            : "border-[#CBD5E1] focus:border-[#0F766E]"
                        }`}
                      />
                      {fieldErrors.timeframe && (
                        <p
                          id="result-config-timeframe-error"
                          role="alert"
                          className="text-xs text-[#B91C1C] mt-1.5"
                        >
                          {fieldErrors.timeframe}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="result-config-followup"
                        className="block text-xs font-medium text-[#475569] mb-1.5"
                      >
                        <CalendarCheck className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                        Follow-up Schedule{" "}
                        <span className="text-[#64748B] font-normal">(optional)</span>
                      </label>
                      <input
                        id="result-config-followup"
                        name="followUp"
                        type="text"
                        maxLength={FIELD_LIMITS.resultFollowUp.max}
                        value={form.followUp}
                        onChange={(e) => {
                          setForm({ ...form, followUp: e.target.value });
                          if (fieldErrors.followUp) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              followUp: undefined,
                            }));
                          }
                        }}
                        placeholder="e.g. Daily check-in"
                        aria-invalid={Boolean(fieldErrors.followUp)}
                        aria-describedby={
                          fieldErrors.followUp
                            ? "result-config-followup-error"
                            : undefined
                        }
                        className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                          fieldErrors.followUp
                            ? "border-[#DC2626] focus:border-[#DC2626]"
                            : "border-[#CBD5E1] focus:border-[#0F766E]"
                        }`}
                      />
                      {fieldErrors.followUp && (
                        <p
                          id="result-config-followup-error"
                          role="alert"
                          className="text-xs text-[#B91C1C] mt-1.5"
                        >
                          {fieldErrors.followUp}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="result-config-default-action"
                      className="block text-xs font-medium text-[#475569] mb-1.5"
                    >
                      Default Action <span className="text-[#DC2626]" aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="result-config-default-action"
                      name="defaultAction"
                      required
                      maxLength={FIELD_LIMITS.resultDefaultAction.max}
                      value={form.defaultAction}
                      onChange={(e) => {
                        setForm({ ...form, defaultAction: e.target.value });
                        if (fieldErrors.defaultAction) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            defaultAction: undefined,
                          }));
                        }
                      }}
                      rows={3}
                      aria-invalid={Boolean(fieldErrors.defaultAction)}
                      aria-describedby={
                        fieldErrors.defaultAction
                          ? "result-config-default-action-error"
                          : undefined
                      }
                      className={`w-full px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] resize-y transition-colors ${
                        fieldErrors.defaultAction
                          ? "border-[#DC2626] focus:border-[#DC2626]"
                          : "border-[#CBD5E1] focus:border-[#0F766E]"
                      }`}
                    />
                    {fieldErrors.defaultAction && (
                      <p
                        id="result-config-default-action-error"
                        role="alert"
                        className="text-xs text-[#B91C1C] mt-1.5"
                      >
                        {fieldErrors.defaultAction}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="result-config-escalation-note"
                      className="block text-xs font-medium text-[#475569] mb-1.5"
                    >
                      Escalation Note <span className="text-[#DC2626]" aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="result-config-escalation-note"
                      name="escalationNote"
                      required
                      maxLength={FIELD_LIMITS.resultEscalationNote.max}
                      value={form.escalationNote}
                      onChange={(e) => {
                        setForm({ ...form, escalationNote: e.target.value });
                        if (fieldErrors.escalationNote) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            escalationNote: undefined,
                          }));
                        }
                      }}
                      rows={2}
                      aria-invalid={Boolean(fieldErrors.escalationNote)}
                      aria-describedby={
                        fieldErrors.escalationNote
                          ? "result-config-escalation-note-error"
                          : undefined
                      }
                      className={`w-full px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] resize-y transition-colors ${
                        fieldErrors.escalationNote
                          ? "border-[#DC2626] focus:border-[#DC2626]"
                          : "border-[#CBD5E1] focus:border-[#0F766E]"
                      }`}
                    />
                    {fieldErrors.escalationNote && (
                      <p
                        id="result-config-escalation-note-error"
                        role="alert"
                        className="text-xs text-[#B91C1C] mt-1.5"
                      >
                        {fieldErrors.escalationNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setFieldErrors({});
                        setEditingUrgency(null);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] cursor-pointer text-sm font-medium"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" /> Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] cursor-pointer text-sm font-medium"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-5 space-y-4">
                  {/* Timeframe & Follow-up pills */}
                  {(config.timeframe || config.followUp) && (
                    <div className="flex flex-wrap gap-2">
                      {config.timeframe && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                          <Clock className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                          <span className="text-[#475569] text-xs">{config.timeframe}</span>
                        </div>
                      )}
                      {config.followUp && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                          <CalendarCheck className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                          <span className="text-[#475569] text-xs">{config.followUp}</span>
                        </div>
                      )}
                    </div>
                  )}
                  <div>
                    <p className="text-[#64748B] text-xs font-semibold mb-1.5">Default Action</p>
                    <p className="text-[#0F172A] leading-relaxed text-sm">{config.defaultAction}</p>
                  </div>
                  <div className={`${ucfg.bg} border ${ucfg.border} rounded-xl p-3.5 flex items-start gap-2.5`}>
                    <ArrowUpRight className={`w-4 h-4 ${ucfg.text} shrink-0 mt-0.5`} aria-hidden="true" />
                    <div>
                      <p className={`${ucfg.text} font-medium mb-0.5 text-xs`}>Escalation Note</p>
                      <p className="text-[#475569] text-xs leading-relaxed">{config.escalationNote}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
