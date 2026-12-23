import { useState } from "react";
import { Edit2, Save, X, ShieldCheck } from "lucide-react";

interface Props {
  disclaimer: string;
  onChange: (text: string) => void;
}

export function StepDisclaimer({ disclaimer, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(disclaimer);

  const handleSave = () => {
    onChange(draft);
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(disclaimer);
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
            onClick={() => { setDraft(disclaimer); setEditing(true); }}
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
          <div className="p-5">
            <label
              htmlFor="triage-disclaimer-text"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Triage Disclaimer Message
            </label>
            <textarea
              id="triage-disclaimer-text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={6}
              className="w-full px-4 py-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] resize-y leading-relaxed"
              placeholder="Enter the disclaimer text shown before starting triage..."
            />
            <div className="flex flex-wrap justify-end gap-3 mt-4">
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-sm font-medium"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" /> Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Changes
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5">
            <p className="text-[#475569] leading-relaxed whitespace-pre-wrap text-sm">
              {disclaimer}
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
