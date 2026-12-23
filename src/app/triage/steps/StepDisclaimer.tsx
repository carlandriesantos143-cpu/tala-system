import { useState } from "react";
import { Edit2, Save, X, ShieldCheck } from "lucide-react";
import {
  FIELD_LIMITS,
  focusFirstInvalidField,
  validateDisclaimerForm,
} from "@/app/utils/adminValidation";

interface Props {
  disclaimer: string;
  onChange: (text: string) => void;
}

export function StepDisclaimer({ disclaimer, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(disclaimer);
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    const validation = validateDisclaimerForm(draft);
    if (!validation.ok) {
      setError(validation.errors.disclaimer ?? validation.message);
      focusFirstInvalidField(
        { disclaimer: "triage-disclaimer-text" },
        "disclaimer",
      );
      return;
    }
    setError(null);
    onChange(validation.value.disclaimer);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(disclaimer);
    setError(null);
    setEditing(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[#0F172A] font-semibold text-base">
            Disclaimer Text
          </h3>
          <p className="text-[#64748B] mt-1 text-xs">
            This message is shown at the start of every triage session before any questions begin.
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setDraft(disclaimer);
              setError(null);
              setEditing(true);
            }}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-[#0F766E] bg-[#F0FDFA] border border-[#CCFBF1] hover:bg-[#CCFBF1]/60 rounded-lg transition-colors cursor-pointer text-sm font-medium"
          >
            <Edit2 className="w-4 h-4" aria-hidden="true" /> Edit Disclaimer
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 py-3.5 bg-[#FFFBEB] border-b border-[#FDE68A]">
          <ShieldCheck className="w-4 h-4 text-[#B45309]" aria-hidden="true" />
          <span className="text-[#92400E] font-medium text-xs">
            Disclaimer Preview
          </span>
        </div>
        {editing ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              handleSave();
            }}
            className="p-5"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="triage-disclaimer-text"
                className="block text-xs font-medium text-[#475569]"
              >
                Triage Disclaimer Message{" "}
                <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] font-mono text-[#64748B]">
                {draft.length.toLocaleString()} /{" "}
                {FIELD_LIMITS.disclaimer.max.toLocaleString()}
              </span>
            </div>
            <textarea
              id="triage-disclaimer-text"
              name="disclaimer"
              required
              maxLength={FIELD_LIMITS.disclaimer.max}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError(null);
              }}
              rows={6}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "triage-disclaimer-error" : undefined}
              className={`w-full px-4 py-3 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] resize-y leading-relaxed transition-colors ${
                error
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
              placeholder="Enter the medical disclaimer shown before starting triage (at least 20 characters)..."
            />
            {error && (
              <p
                id="triage-disclaimer-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-3 mt-4">
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-sm font-medium"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" /> Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Changes
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5">
            <p className="text-[#475569] leading-relaxed whitespace-pre-wrap text-sm">
              {disclaimer || "No disclaimer configured."}
            </p>
          </div>
        )}
      </div>

      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-start gap-3">
        <div className="bg-[#F0FDFA] border border-[#CCFBF1] p-1.5 rounded-lg shrink-0 mt-0.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
        </div>
        <p className="text-[#475569] leading-relaxed text-xs">
          <strong className="text-[#0F172A]">Tip:</strong> Keep the disclaimer clear and concise. It should remind residents and health staff that this guide supports, and does not replace, professional medical diagnosis or emergency care.
        </p>
      </div>
    </div>
  );
}
