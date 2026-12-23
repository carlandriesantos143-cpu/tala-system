import { Plus, Edit2, Trash2, Users, Calendar, ArrowUp, ArrowDown } from "lucide-react";
import type { AgeGroup, UserType } from "../types";
import { useState } from "react";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import {
  FIELD_LIMITS,
  focusFirstInvalidField,
  nextNumericId,
  validateAgeGroupForm,
  validateUserTypeForm,
  type AgeGroupField,
  type FieldErrors,
  type UserTypeField,
} from "@/app/utils/adminValidation";

interface Props {
  ageGroups: AgeGroup[];
  userTypes: UserType[];
  onChangeAgeGroups: (groups: AgeGroup[]) => void;
  onChangeUserTypes: (types: UserType[]) => void;
}

type ModalMode = null | { kind: "age"; editing: AgeGroup | null } | { kind: "user"; editing: UserType | null };

export function StepPatientContext({ ageGroups, userTypes, onChangeAgeGroups, onChangeUserTypes }: Props) {
  const [modal, setModal] = useState<ModalMode>(null);
  const [ageForm, setAgeForm] = useState({ label: "", rangeDesc: "" });
  const [userForm, setUserForm] = useState({ label: "", description: "" });
  const [ageErrors, setAgeErrors] = useState<FieldErrors<AgeGroupField>>({});
  const [userErrors, setUserErrors] = useState<FieldErrors<UserTypeField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<{ kind: "age" | "user"; id: number } | null>(null);

  const openAddAge = () => {
    setAgeForm({ label: "", rangeDesc: "" });
    setAgeErrors({});
    setModal({ kind: "age", editing: null });
  };
  const openEditAge = (g: AgeGroup) => {
    setAgeForm({ label: g.label, rangeDesc: g.rangeDesc });
    setAgeErrors({});
    setModal({ kind: "age", editing: g });
  };
  const openAddUser = () => {
    setUserForm({ label: "", description: "" });
    setUserErrors({});
    setModal({ kind: "user", editing: null });
  };
  const openEditUser = (u: UserType) => {
    setUserForm({ label: u.label, description: u.description });
    setUserErrors({});
    setModal({ kind: "user", editing: u });
  };

  const saveAge = () => {
    const editingId = modal?.kind === "age" ? modal.editing?.id : undefined;
    const otherLabels = ageGroups
      .filter((g) => g.id !== editingId)
      .map((g) => g.label);
    const validation = validateAgeGroupForm(ageForm, otherLabels);
    if (!validation.ok) {
      setAgeErrors(validation.errors);
      focusFirstInvalidField(
        { label: "age-group-label", rangeDesc: "age-group-range" },
        validation.firstErrorField,
      );
      return;
    }

    setAgeErrors({});
    const cleaned = validation.value;
    if (modal?.kind === "age" && modal.editing) {
      onChangeAgeGroups(
        ageGroups.map((g) =>
          g.id === modal.editing!.id ? { ...g, ...cleaned } : g,
        ),
      );
    } else {
      const id = nextNumericId(ageGroups.map((g) => g.id));
      onChangeAgeGroups([...ageGroups, { id, ...cleaned, enabled: true }]);
    }
    setModal(null);
  };

  const saveUser = () => {
    const editingId = modal?.kind === "user" ? modal.editing?.id : undefined;
    const otherLabels = userTypes
      .filter((u) => u.id !== editingId)
      .map((u) => u.label);
    const validation = validateUserTypeForm(userForm, otherLabels);
    if (!validation.ok) {
      setUserErrors(validation.errors);
      focusFirstInvalidField(
        { label: "user-type-label", description: "user-type-desc" },
        validation.firstErrorField,
      );
      return;
    }

    setUserErrors({});
    const cleaned = validation.value;
    if (modal?.kind === "user" && modal.editing) {
      onChangeUserTypes(
        userTypes.map((u) =>
          u.id === modal.editing!.id ? { ...u, ...cleaned } : u,
        ),
      );
    } else {
      const id = nextNumericId(userTypes.map((u) => u.id));
      onChangeUserTypes([...userTypes, { id, ...cleaned, enabled: true }]);
    }
    setModal(null);
  };

  const deleteAge = (id: number) => { onChangeAgeGroups(ageGroups.filter((g) => g.id !== id)); setDeleteConfirm(null); };
  const deleteUser = (id: number) => { onChangeUserTypes(userTypes.filter((u) => u.id !== id)); setDeleteConfirm(null); };

  const toggleAge = (id: number) => onChangeAgeGroups(ageGroups.map((g) => g.id === id ? { ...g, enabled: !g.enabled } : g));
  const toggleUser = (id: number) => onChangeUserTypes(userTypes.map((u) => u.id === id ? { ...u, enabled: !u.enabled } : u));

  const moveAge = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= ageGroups.length) return;
    const next = [...ageGroups];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    onChangeAgeGroups(next);
  };

  const moveUser = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= userTypes.length) return;
    const next = [...userTypes];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    onChangeUserTypes(next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-[#0F172A] font-semibold text-base">Patient Context</h3>
        <p className="text-[#64748B] mt-1 text-xs">
          Define the age groups and user types available during triage. These determine which protocols and questions are shown.
        </p>
      </div>

      {/* Age Groups */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span className="text-[#0F172A] font-medium text-sm">Age Groups</span>
            <span className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md text-xs font-mono">
              {ageGroups.length}
            </span>
          </div>
          <button
            type="button"
            onClick={openAddAge}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Group
          </button>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {ageGroups.map((g, idx) => (
            <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-[#F8FAFC] transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={g.enabled}
                  onClick={() => toggleAge(g.id)}
                  aria-label={`${g.enabled ? "Disable" : "Enable"} ${g.label}`}
                  title={g.enabled ? `Disable ${g.label}` : `Enable ${g.label}`}
                  className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg cursor-pointer shrink-0"
                >
                  <span
                    className={`w-9 h-5 rounded-full transition-colors relative block ${
                      g.enabled ? "bg-[#0F766E]" : "bg-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all block ${
                        g.enabled ? "left-4.5" : "left-0.5"
                      }`}
                    />
                  </span>
                </button>
                <div className="min-w-0">
                  <span className={`block font-medium text-sm ${g.enabled ? "text-[#0F172A]" : "text-[#64748B]"}`}>
                    {g.label}
                  </span>
                  <span className="text-xs text-[#64748B]">{g.rangeDesc}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveAge(idx, -1)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label={`Move age group ${g.label} up`}
                  title="Move up"
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === ageGroups.length - 1}
                  onClick={() => moveAge(idx, 1)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label={`Move age group ${g.label} down`}
                  title="Move down"
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditAge(g)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                  aria-label={`Edit age group ${g.label}`}
                  title={`Edit age group ${g.label}`}
                >
                  <Edit2 className="w-4 h-4" aria-hidden="true" />
                </button>
                {deleteConfirm?.kind === "age" && deleteConfirm.id === g.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => deleteAge(g.id)}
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
                    onClick={() => setDeleteConfirm({ kind: "age", id: g.id })}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                    aria-label={`Delete age group ${g.label}`}
                    title={`Delete age group ${g.label}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {ageGroups.length === 0 && (
            <div className="px-5 py-8 text-center text-sm text-[#64748B]">No age groups defined</div>
          )}
        </div>
      </div>

      {/* User Types */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span className="text-[#0F172A] font-medium text-sm">User Types</span>
            <span className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md text-xs font-mono">
              {userTypes.length}
            </span>
          </div>
          <button
            type="button"
            onClick={openAddUser}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Type
          </button>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {userTypes.map((u, idx) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-[#F8FAFC] transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={u.enabled}
                  onClick={() => toggleUser(u.id)}
                  aria-label={`${u.enabled ? "Disable" : "Enable"} ${u.label}`}
                  title={u.enabled ? `Disable ${u.label}` : `Enable ${u.label}`}
                  className="min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-lg cursor-pointer shrink-0"
                >
                  <span
                    className={`w-9 h-5 rounded-full transition-colors relative block ${
                      u.enabled ? "bg-[#0F766E]" : "bg-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all block ${
                        u.enabled ? "left-4.5" : "left-0.5"
                      }`}
                    />
                  </span>
                </button>
                <div className="min-w-0">
                  <span className={`block font-medium text-sm ${u.enabled ? "text-[#0F172A]" : "text-[#64748B]"}`}>
                    {u.label}
                  </span>
                  <span className="text-xs text-[#64748B]">{u.description}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveUser(idx, -1)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label={`Move user type ${u.label} up`}
                  title="Move up"
                >
                  <ArrowUp className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === userTypes.length - 1}
                  onClick={() => moveUser(idx, 1)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label={`Move user type ${u.label} down`}
                  title="Move down"
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditUser(u)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                  aria-label={`Edit user type ${u.label}`}
                  title={`Edit user type ${u.label}`}
                >
                  <Edit2 className="w-4 h-4" aria-hidden="true" />
                </button>
                {deleteConfirm?.kind === "user" && deleteConfirm.id === u.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => deleteUser(u.id)}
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
                    onClick={() => setDeleteConfirm({ kind: "user", id: u.id })}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                    aria-label={`Delete user type ${u.label}`}
                    title={`Delete user type ${u.label}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {userTypes.length === 0 && (
            <div className="px-5 py-8 text-center text-sm text-[#64748B]">No user types defined</div>
          )}
        </div>
      </div>

      {/* Add / Edit Patient Context Modal */}
      <AccessibleModal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={
          modal?.kind === "age"
            ? modal.editing
              ? "Edit Age Group"
              : "Add Age Group"
            : modal?.editing
              ? "Edit User Type"
              : "Add User Type"
        }
        maxWidthClassName="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="patient-context-form"
              className="min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
            >
              {modal?.editing ? "Save Changes" : "Add"}
            </button>
          </>
        }
      >
        <form
          id="patient-context-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (modal?.kind === "age") saveAge();
            else saveUser();
          }}
        >
          {modal?.kind === "age" ? (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="age-group-label"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Group Name{" "}
                  <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="age-group-label"
                  name="label"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ageGroupLabel.max}
                  value={ageForm.label}
                  onChange={(e) => {
                    setAgeForm({ ...ageForm, label: e.target.value });
                    if (ageErrors.label) {
                      setAgeErrors((prev) => ({ ...prev, label: undefined }));
                    }
                  }}
                  placeholder="e.g. Infant"
                  aria-invalid={Boolean(ageErrors.label)}
                  aria-describedby={
                    ageErrors.label ? "age-group-label-error" : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    ageErrors.label
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {ageErrors.label && (
                  <p
                    id="age-group-label-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {ageErrors.label}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="age-group-range"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Age Range Description{" "}
                  <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="age-group-range"
                  name="rangeDesc"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.ageGroupRange.max}
                  value={ageForm.rangeDesc}
                  onChange={(e) => {
                    setAgeForm({ ...ageForm, rangeDesc: e.target.value });
                    if (ageErrors.rangeDesc) {
                      setAgeErrors((prev) => ({
                        ...prev,
                        rangeDesc: undefined,
                      }));
                    }
                  }}
                  placeholder="e.g. 1 - 11 months"
                  aria-invalid={Boolean(ageErrors.rangeDesc)}
                  aria-describedby={
                    ageErrors.rangeDesc ? "age-group-range-error" : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    ageErrors.rangeDesc
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {ageErrors.rangeDesc && (
                  <p
                    id="age-group-range-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {ageErrors.rangeDesc}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="user-type-label"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  User Type Name{" "}
                  <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="user-type-label"
                  name="label"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.userTypeLabel.max}
                  value={userForm.label}
                  onChange={(e) => {
                    setUserForm({ ...userForm, label: e.target.value });
                    if (userErrors.label) {
                      setUserErrors((prev) => ({ ...prev, label: undefined }));
                    }
                  }}
                  placeholder="e.g. Community Health Worker"
                  aria-invalid={Boolean(userErrors.label)}
                  aria-describedby={
                    userErrors.label ? "user-type-label-error" : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    userErrors.label
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {userErrors.label && (
                  <p
                    id="user-type-label-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {userErrors.label}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="user-type-desc"
                  className="block text-xs font-medium text-[#475569] mb-1.5"
                >
                  Description{" "}
                  <span className="text-[#64748B] font-normal">(optional)</span>
                </label>
                <input
                  id="user-type-desc"
                  name="description"
                  type="text"
                  maxLength={FIELD_LIMITS.userTypeDesc.max}
                  value={userForm.description}
                  onChange={(e) => {
                    setUserForm({ ...userForm, description: e.target.value });
                    if (userErrors.description) {
                      setUserErrors((prev) => ({
                        ...prev,
                        description: undefined,
                      }));
                    }
                  }}
                  placeholder="Brief description of this user type"
                  aria-invalid={Boolean(userErrors.description)}
                  aria-describedby={
                    userErrors.description ? "user-type-desc-error" : undefined
                  }
                  className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    userErrors.description
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {userErrors.description && (
                  <p
                    id="user-type-desc-error"
                    role="alert"
                    className="text-xs text-[#B91C1C] mt-1.5"
                  >
                    {userErrors.description}
                  </p>
                )}
              </div>
            </div>
          )}
        </form>
      </AccessibleModal>
    </div>
  );
}
