import { useState } from "react";
import { Plus, Edit2, Trash2, AlertCircle, AlertTriangle, ShieldAlert, ArrowUp, ArrowDown } from "lucide-react";
import type { RedFlag } from "../types";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import {
  FIELD_LIMITS,
  focusFirstInvalidField,
  nextNumericId,
  validateRedFlagForm,
  type FieldErrors,
  type RedFlagField,
} from "@/app/utils/adminValidation";

interface Props {
  redFlags: RedFlag[];
  onChange: (flags: RedFlag[]) => void;
}

const severityConfig = {
  Critical: { bg: "bg-[#FEF2F2]", text: "text-[#B91C1C]", border: "border-[#FECACA]", dot: "bg-[#DC2626]", icon: AlertCircle },
  High: { bg: "bg-[#FFFBEB]", text: "text-[#92400E]", border: "border-[#FDE68A]", dot: "bg-[#B45309]", icon: AlertTriangle },
};

const emptyForm = { symptom: "", severity: "Critical" as "Critical" | "High", instruction: "" };

export function StepRedFlags({ redFlags, onChange }: Props) {
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<RedFlagField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const openAdd = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setEditingId(null);
    setShowModal(true);
  };
  const openEdit = (f: RedFlag) => {
    setForm({
      symptom: f.symptom,
      severity: f.severity,
      instruction: f.instruction,
    });
    setFieldErrors({});
    setEditingId(f.id);
    setShowModal(true);
  };

  const handleSave = () => {
    const validation = validateRedFlagForm(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(
        {
          symptom: "red-flag-symptom",
          instruction: "red-flag-instruction",
        },
        validation.firstErrorField,
      );
      return;
    }

    setFieldErrors({});
    const cleaned = validation.value;
    if (editingId) {
      onChange(
        redFlags.map((f) => (f.id === editingId ? { ...f, ...cleaned } : f)),
      );
    } else {
      const id = nextNumericId(redFlags.map((f) => f.id));
      onChange([...redFlags, { id, ...cleaned }]);
    }
    setShowModal(false);
  };

  const handleDelete = (id: number) => { onChange(redFlags.filter((f) => f.id !== id)); setDeleteConfirm(null); };

  const moveRedFlag = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= redFlags.length) return;
    const next = [...redFlags];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    onChange(next);
  };

  const criticalCount = redFlags.filter((f) => f.severity === "Critical").length;
  const highCount = redFlags.filter((f) => f.severity === "High").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[#0F172A] font-semibold text-base">Red Flag Checklist</h3>
          <p className="text-[#64748B] mt-1 text-xs">
            Emergency symptoms that bypass normal triage and trigger immediate action. These are checked first.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> Add Red Flag
        </button>
      </div>

      {/* Summary chips */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
          <div className="w-2 h-2 rounded-full bg-[#DC2626]" aria-hidden="true" />
          <span className="text-[#B91C1C] text-xs">Critical: <strong>{criticalCount}</strong></span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg">
          <div className="w-2 h-2 rounded-full bg-[#B45309]" aria-hidden="true" />
          <span className="text-[#92400E] text-xs">High: <strong>{highCount}</strong></span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-[#E2E8F0] rounded-lg">
          <span className="text-[#475569] text-xs">Total: <strong className="font-mono text-[#0F172A]">{redFlags.length}</strong></span>
        </div>
      </div>

      {/* Cards */}
      <div className="space-y-3">
        {redFlags.map((flag, idx) => {
          const config = severityConfig[flag.severity];
          const SevIcon = config.icon;
          return (
            <div key={flag.id} className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="flex">
                <div className={`w-1.5 ${config.dot} shrink-0`} aria-hidden="true" />
                <div className="flex-1 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className={`${config.bg} p-2 rounded-lg shrink-0 mt-0.5`}>
                        <SevIcon className={`w-4 h-4 ${config.text}`} aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold">
                            #{idx + 1}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-md border ${config.bg} ${config.border} ${config.text} text-xs font-medium`}>
                            {flag.severity}
                          </span>
                        </div>
                        <p className="text-[#0F172A] font-medium mt-1.5 text-sm">{flag.symptom}</p>
                        <div className="mt-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3">
                          <p className="text-[#64748B] text-[11px] font-semibold mb-1">Instruction</p>
                          <p className="text-[#475569] leading-relaxed text-xs">{flag.instruction}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveRedFlag(idx, -1)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        aria-label={`Move red flag ${flag.symptom} up`}
                        title="Move up"
                      >
                        <ArrowUp className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === redFlags.length - 1}
                        onClick={() => moveRedFlag(idx, 1)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        aria-label={`Move red flag ${flag.symptom} down`}
                        title="Move down"
                      >
                        <ArrowDown className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(flag)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                        aria-label={`Edit red flag ${flag.symptom}`}
                        title={`Edit red flag ${flag.symptom}`}
                      >
                        <Edit2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      {deleteConfirm === flag.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(flag.id)}
                            className="min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer text-xs font-medium"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm(null)}
                            className="min-h-[44px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg cursor-pointer text-xs font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirm(flag.id)}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                          aria-label={`Delete red flag ${flag.symptom}`}
                          title={`Delete red flag ${flag.symptom}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {redFlags.length === 0 && (
          <div className="bg-white rounded-xl p-10 text-center border border-[#E2E8F0]">
            <ShieldAlert className="w-8 h-8 text-[#64748B] mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm text-[#64748B]">No red flags defined yet</p>
          </div>
        )}
      </div>

      {/* Add / Edit Red Flag Modal */}
      <AccessibleModal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? "Edit Red Flag" : "Add Red Flag"}
        maxWidthClassName="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="red-flag-form"
              className="min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
            >
              {editingId ? "Save Changes" : "Add Red Flag"}
            </button>
          </>
        }
      >
        <form
          id="red-flag-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="red-flag-symptom"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Emergency Symptom{" "}
              <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="red-flag-symptom"
              name="symptom"
              type="text"
              required
              maxLength={FIELD_LIMITS.redFlagSymptom.max}
              value={form.symptom}
              onChange={(e) => {
                setForm({ ...form, symptom: e.target.value });
                if (fieldErrors.symptom) {
                  setFieldErrors((prev) => ({ ...prev, symptom: undefined }));
                }
              }}
              placeholder="e.g. Unconscious or unresponsive"
              aria-invalid={Boolean(fieldErrors.symptom)}
              aria-describedby={
                fieldErrors.symptom ? "red-flag-symptom-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.symptom
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.symptom && (
              <p
                id="red-flag-symptom-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.symptom}
              </p>
            )}
          </div>
          <fieldset>
            <legend className="block text-xs font-medium text-[#475569] mb-1.5">
              Severity
            </legend>
            <div className="grid grid-cols-2 gap-3">
              {(["Critical", "High"] as const).map((s) => {
                const c = severityConfig[s];
                const sel = form.severity === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sel}
                    onClick={() => {
                      setForm({ ...form, severity: s });
                      if (fieldErrors.severity) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          severity: undefined,
                        }));
                      }
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[44px] p-3 rounded-lg border-2 transition-colors cursor-pointer ${
                      sel
                        ? `${c.bg} border-current ${c.text}`
                        : "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${sel ? c.dot : "bg-[#94A3B8]"}`}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium">{s}</span>
                  </button>
                );
              })}
            </div>
            {fieldErrors.severity && (
              <p role="alert" className="text-xs text-[#B91C1C] mt-1.5">
                {fieldErrors.severity}
              </p>
            )}
          </fieldset>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="red-flag-instruction"
                className="block text-xs font-medium text-[#475569]"
              >
                Immediate Action Instruction{" "}
                <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] font-mono text-[#64748B]">
                {form.instruction.length} / {FIELD_LIMITS.redFlagInstruction.max}
              </span>
            </div>
            <textarea
              id="red-flag-instruction"
              name="instruction"
              required
              maxLength={FIELD_LIMITS.redFlagInstruction.max}
              value={form.instruction}
              onChange={(e) => {
                setForm({ ...form, instruction: e.target.value });
                if (fieldErrors.instruction) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    instruction: undefined,
                  }));
                }
              }}
              placeholder="What should the responder do immediately?"
              rows={3}
              aria-invalid={Boolean(fieldErrors.instruction)}
              aria-describedby={
                fieldErrors.instruction
                  ? "red-flag-instruction-error"
                  : undefined
              }
              className={`w-full px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] resize-y transition-colors ${
                fieldErrors.instruction
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.instruction && (
              <p
                id="red-flag-instruction-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.instruction}
              </p>
            )}
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}
