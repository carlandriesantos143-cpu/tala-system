import { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Phone,
  MapPin,
  Building2,
  Loader2,
  RefreshCw,
  CheckCircle2,
  PowerOff,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { refreshResidentCacheInBackground } from "@/app/services/syncService";
import { canDeleteContent } from "@/app/utils/permissions";
import {
  CONTACT_TYPES,
  FIELD_LIMITS,
  PHONE_MAX_LENGTH,
  SEARCH_MAX_LENGTH,
  focusFirstInvalidField,
  validateContactForm,
  type ContactField,
  type FieldErrors,
} from "@/app/utils/adminValidation";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import { toast } from "sonner";

interface Contact {
  id: string;
  name: string;
  role: string;
  facility: string;
  phone: string;
  location: string;
  status: "Active" | "Inactive";
  type: "Hospital" | "Health Center" | "Emergency" | "Government";
}

const types = CONTACT_TYPES;

const CONTACT_FIELD_IDS: Record<ContactField, string> = {
  name: "contact-name",
  role: "contact-role",
  phone: "contact-phone",
  facility: "contact-facility",
  location: "contact-location",
  type: "contacts-type",
  status: "contacts-status",
};

type ContactForm = Omit<Contact, "id">;

const emptyForm: ContactForm = { name: "", role: "", facility: "", phone: "", location: "", status: "Active", type: "Health Center" };

const typeColors: Record<string, { bg: string; text: string; border: string }> = {
  Hospital: { bg: "bg-[#F0FDFA]", text: "text-[#0F766E]", border: "border-[#CCFBF1]" },
  "Health Center": { bg: "bg-[#F0FDF4]", text: "text-[#15803D]", border: "border-[#BBF7D0]" },
  Emergency: { bg: "bg-[#FEF2F2]", text: "text-[#B91C1C]", border: "border-[#FECACA]" },
  Government: { bg: "bg-[#F8FAFC]", text: "text-[#334155]", border: "border-[#E2E8F0]" },
};

export function ContactsPage() {
  const { user, role, isDemoMode } = useAuth();
  const allowDelete = canDeleteContent(role);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [filterStatus, setFilterStatus] = useState<"All" | "Active" | "Inactive">("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactForm>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<ContactField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    void fetchContacts();
  }, [isDemoMode]);

  const fetchContacts = async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    if (isBg) setRefreshing(true);
    else setLoading(true);
    try {
      if (isDemoMode) {
        setContacts(demoSandbox.getContacts());
        return;
      }

      const { data, error } = await supabase
        .from("emergency_contacts")
        .select("*")
        .order("name", { ascending: true });

      if (!error && data) {
        setContacts(data as Contact[]);
      } else if (error) {
        console.error("Error loading contacts:", error);
        toast.error("Failed to load contacts. Check your connection.");
      }
    } finally {
      if (isBg) setRefreshing(false);
      else setLoading(false);
    }
  };

  const filtered = contacts.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (c.name ?? "").toLowerCase().includes(q) ||
      (c.phone ?? "").toLowerCase().includes(q) ||
      (c.facility ?? "").toLowerCase().includes(q) ||
      (c.location ?? "").toLowerCase().includes(q);
    const matchType = filterType === "All" || c.type === filterType;
    const matchStatus = filterStatus === "All" || c.status === filterStatus;
    return matchSearch && matchType && matchStatus;
  });

  const openAdd = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setEditingId(null);
    setShowModal(true);
  };

  const openEdit = (contact: Contact) => {
    setForm({
      name: contact.name,
      role: contact.role ?? "",
      facility: contact.facility ?? "",
      phone: contact.phone,
      location: contact.location ?? "",
      status: contact.status,
      type: contact.type,
    });
    setFieldErrors({});
    setEditingId(contact.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    const validation = validateContactForm(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(CONTACT_FIELD_IDS, validation.firstErrorField);
      return;
    }
    if (saving) return;

    const payload = validation.value;
    setFieldErrors({});
    setSaving(true);

    try {
      if (isDemoMode) {
        if (!user) {
          toast.error("You must be signed in to save.");
          return;
        }
        demoSandbox.saveContact(payload, editingId, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchContacts({ background: true });
        setShowModal(false);
        toast.success(
          editingId
            ? "Contact updated in Demo Sandbox."
            : "Contact added in Demo Sandbox.",
        );
        return;
      }

      if (editingId) {
        const { data: updatedRows, error } = await supabase
          .from("emergency_contacts")
          .update(payload)
          .eq("id", editingId)
          .select("id");

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            "Update was rejected by database permissions or the contact no longer exists.",
          );
        }
      } else {
        const { data: insertedRows, error } = await supabase
          .from("emergency_contacts")
          .insert([payload])
          .select("id");

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error("Insert was rejected by database permissions.");
        }
      }

      await fetchContacts({ background: true });
      refreshResidentCacheInBackground();
      setShowModal(false);
      toast.success(editingId ? "Contact updated." : "Contact added.");
    } catch (error: unknown) {
      console.error("Error saving contact:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to save contact: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (contact: Contact) => {
    if (!user) {
      toast.error("You must be signed in to update contact status.");
      return;
    }
    if (togglingId) return;

    const nextStatus: Contact["status"] =
      contact.status === "Active" ? "Inactive" : "Active";

    setTogglingId(contact.id);
    try {
      if (isDemoMode) {
        demoSandbox.toggleContactStatus(contact.id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchContacts({ background: true });
        toast.success(
          nextStatus === "Active"
            ? "Contact activated in Demo Sandbox."
            : "Contact set to Inactive in Demo Sandbox.",
        );
        return;
      }

      const { data: updatedRows, error } = await supabase
        .from("emergency_contacts")
        .update({ status: nextStatus })
        .eq("id", contact.id)
        .select("id");

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error(
          "Status update was rejected by database permissions or the contact no longer exists.",
        );
      }

      await fetchContacts({ background: true });
      refreshResidentCacheInBackground();
      toast.success(
        nextStatus === "Active"
          ? "Contact activated."
          : "Contact set to Inactive.",
      );
    } catch (error: unknown) {
      console.error("Error toggling contact status:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to update contact status: ${msg}`);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!allowDelete || !user) {
      toast.error("Only Super Admins can permanently delete contacts.");
      setDeleteConfirm(null);
      return;
    }
    if (deletingId) return;

    setDeletingId(id);
    try {
      if (isDemoMode) {
        demoSandbox.deleteContact(id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchContacts({ background: true });
        toast.success("Contact deleted from Demo Sandbox.");
        setDeleteConfirm(null);
        return;
      }

      const { data: deletedRows, error } = await supabase
        .from("emergency_contacts")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "Delete was rejected by database permissions or the contact no longer exists.",
        );
      }

      await fetchContacts({ background: true });
      refreshResidentCacheInBackground();
      toast.success("Contact deleted.");
      setDeleteConfirm(null);
    } catch (error: unknown) {
      console.error("Error deleting contact:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete contact: ${msg}`);
    } finally {
      setDeletingId(null);
    }
  };

  const activeCount = contacts.filter((c) => c.status === "Active").length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        {[
          { label: "Total Contacts", value: contacts.length, icon: Phone, iconColor: "text-[#0F766E]" },
          { label: "Active", value: activeCount, icon: Building2, iconColor: "text-[#15803D]" },
          { label: "Emergency Lines", value: contacts.filter(c => c.type === "Emergency").length, icon: Phone, iconColor: "text-[#B91C1C]" },
          { label: "Health Facilities", value: contacts.filter(c => c.type === "Hospital" || c.type === "Health Center").length, icon: MapPin, iconColor: "text-[#B45309]" },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="p-4 flex items-center gap-3">
              <Icon className={`w-5 h-5 shrink-0 ${s.iconColor}`} aria-hidden="true" />
              <div>
                <p className="text-xs text-[#64748B]">{s.label}</p>
                <p className="text-xl font-bold font-mono text-[#0F172A]">{s.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <search className="relative flex-1 sm:flex-none sm:w-72 min-w-[200px]">
            <label htmlFor="contacts-search" className="sr-only">
              Search contacts
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="contacts-search"
              type="search"
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search name, phone, facility, or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] transition-colors"
            />
          </search>
          <label htmlFor="contacts-filter-type" className="sr-only">
            Filter by contact type
          </label>
          <select
            id="contacts-filter-type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Types</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <label htmlFor="contacts-filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="contacts-filter-status"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as "All" | "Active" | "Inactive")
            }
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchContacts({ background: true })}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] rounded-lg transition-colors cursor-pointer text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Add Contact
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="Emergency contacts table"
          tabIndex={0}
        >
          <table className="w-full min-w-[700px] border-collapse">
            <caption className="sr-only">Emergency contacts directory</caption>
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                {["NAME", "TYPE", "PHONE", "LOCATION", "STATUS", "ACTIONS"].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`${i === 5 ? "text-right" : "text-left"} px-6 py-3.5 text-xs font-semibold text-[#475569]`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <div className="flex justify-center items-center gap-2 text-[#0F766E]">
                      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                      <span className="text-sm text-[#475569]">Loading contacts...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-[#64748B]">
                    No contacts found
                  </td>
                </tr>
              ) : (
                filtered.map((contact) => {
                  const tc = typeColors[contact.type] || typeColors["Health Center"];
                  return (
                    <tr key={contact.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-6 py-3.5">
                        <div>
                          <span className="text-sm font-medium text-[#0F172A] block">{contact.name}</span>
                          <span className="text-xs text-[#64748B]">{contact.role}</span>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-medium border ${tc.bg} ${tc.text} ${tc.border}`}>
                          {contact.type}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-sm font-mono text-[#0F172A] whitespace-nowrap">{contact.phone}</td>
                      <td className="px-6 py-3.5 text-xs text-[#475569]">{contact.location}</td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-md text-xs font-medium border ${
                            contact.status === "Active"
                              ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                              : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]"
                          }`}
                        >
                          {contact.status}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={togglingId === contact.id}
                            onClick={() => void handleToggleStatus(contact)}
                            className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              contact.status === "Active"
                                ? "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#B45309] hover:text-[#92400E]"
                                : "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]"
                            }`}
                          >
                            {togglingId === contact.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : contact.status === "Active" ? (
                              <PowerOff className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            {contact.status === "Active" ? "Set Inactive" : "Activate"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${contact.name}`}
                            title="Edit Contact"
                            onClick={() => openEdit(contact)}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {allowDelete &&
                            (deleteConfirm === contact.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === contact.id}
                                  onClick={() => void handleDelete(contact.id)}
                                  className="inline-flex items-center gap-1 min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                                >
                                  {deletingId === contact.id && (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  )}
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === contact.id}
                                  onClick={() => setDeleteConfirm(null)}
                                  className="min-h-[44px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Delete ${contact.name}`}
                                title="Delete Contact (Super Admin)"
                                onClick={() => setDeleteConfirm(contact.id)}
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Contact Modal */}
      <AccessibleModal
        open={showModal}
        onClose={() => setShowModal(false)}
        preventClose={saving}
        title={editingId ? "Edit Contact" : "Add New Contact"}
        maxWidthClassName="max-w-lg"
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowModal(false)}
              className="min-h-[44px] px-5 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="contact-modal-form"
              disabled={saving}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {editingId ? "Save Changes" : "Add Contact"}
            </button>
          </>
        }
      >
        <form
          id="contact-modal-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="contact-name"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Name <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="contact-name"
              name="name"
              type="text"
              required
              maxLength={FIELD_LIMITS.contactName.max}
              autoComplete="organization"
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              placeholder="Contact or facility name"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "contact-name-error" : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.name
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.name && (
              <p
                id="contact-name-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.name}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contact-role"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Role <span className="text-[#64748B] font-normal">(optional)</span>
              </label>
              <input
                id="contact-role"
                name="role"
                type="text"
                maxLength={FIELD_LIMITS.contactRole.max}
                value={form.role}
                onChange={(e) => {
                  setForm({ ...form, role: e.target.value });
                  if (fieldErrors.role) {
                    setFieldErrors((prev) => ({ ...prev, role: undefined }));
                  }
                }}
                placeholder="e.g. Primary Care (24/7)"
                aria-invalid={Boolean(fieldErrors.role)}
                aria-describedby={fieldErrors.role ? "contact-role-error" : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                  fieldErrors.role
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              {fieldErrors.role && (
                <p
                  id="contact-role-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.role}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="contact-phone"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Phone <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <input
                id="contact-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                maxLength={PHONE_MAX_LENGTH}
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value });
                  if (fieldErrors.phone) {
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                  }
                }}
                placeholder="911, (02) 8651-7800, or 0917-123-4567"
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={
                  fieldErrors.phone ? "contact-phone-error" : undefined
                }
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm font-mono text-[#0F172A] placeholder:font-sans placeholder:text-[#64748B] transition-colors ${
                  fieldErrors.phone
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              {fieldErrors.phone && (
                <p
                  id="contact-phone-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.phone}
                </p>
              )}
            </div>
          </div>
          <div>
            <label
              htmlFor="contact-facility"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Facility <span className="text-[#64748B] font-normal">(optional)</span>
            </label>
            <input
              id="contact-facility"
              name="facility"
              type="text"
              maxLength={FIELD_LIMITS.contactFacility.max}
              value={form.facility}
              onChange={(e) => {
                setForm({ ...form, facility: e.target.value });
                if (fieldErrors.facility) {
                  setFieldErrors((prev) => ({ ...prev, facility: undefined }));
                }
              }}
              placeholder="Facility or agency name"
              aria-invalid={Boolean(fieldErrors.facility)}
              aria-describedby={
                fieldErrors.facility ? "contact-facility-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.facility
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.facility && (
              <p
                id="contact-facility-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.facility}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="contact-location"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Location <span className="text-[#64748B] font-normal">(optional)</span>
            </label>
            <input
              id="contact-location"
              name="location"
              type="text"
              maxLength={FIELD_LIMITS.contactLocation.max}
              autoComplete="street-address"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                if (fieldErrors.location) {
                  setFieldErrors((prev) => ({ ...prev, location: undefined }));
                }
              }}
              placeholder="e.g. Nationwide or street address"
              aria-invalid={Boolean(fieldErrors.location)}
              aria-describedby={
                fieldErrors.location ? "contact-location-error" : undefined
              }
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.location
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.location && (
              <p
                id="contact-location-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.location}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="contacts-type"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Type
              </label>
              <select
                id="contacts-type"
                name="type"
                value={form.type}
                onChange={(e) => {
                  setForm({ ...form, type: e.target.value as Contact["type"] });
                  if (fieldErrors.type) {
                    setFieldErrors((prev) => ({ ...prev, type: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.type)}
                aria-describedby={
                  fieldErrors.type ? "contacts-type-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                {types.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {fieldErrors.type && (
                <p
                  id="contacts-type-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.type}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="contacts-status"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Status
              </label>
              <select
                id="contacts-status"
                name="status"
                value={form.status}
                onChange={(e) => {
                  setForm({
                    ...form,
                    status: e.target.value as "Active" | "Inactive",
                  });
                  if (fieldErrors.status) {
                    setFieldErrors((prev) => ({ ...prev, status: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={
                  fieldErrors.status ? "contacts-status-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
              {fieldErrors.status && (
                <p
                  id="contacts-status-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.status}
                </p>
              )}
            </div>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}