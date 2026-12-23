import { useState, useMemo, type FormEvent } from "react";
import {
  ArrowLeft,
  Search,
  Phone,
  MapPin,
  X,
  Plus,
  Trash2,
  Lock,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { db, type PersonalContact } from "../../services/localDB";
import { SyncIndicator } from "../../components/shared/SyncIndicator";
import { useLanguage } from "../../context/LanguageContext";
import {
  PERSONAL_CONTACT_LABELS,
  PHONE_MAX_LENGTH,
  removePersonalContactWithUndo,
  sanitizeDialNumber,
  validatePersonalContactInput,
  type PersonalContactField,
  type PersonalContactLabel,
} from "../../utils/personalContacts";

interface MobileContactsProps {
  onBack: () => void;
}

interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
  location: string;
  type: string;
}

export function MobileContacts({ onBack }: MobileContactsProps) {
  const { t } = useLanguage();
  const rawContacts = useLiveQuery(() => db.contacts.toArray(), []) || [];
  const personalContacts =
    useLiveQuery(
      () => db.personalContacts.orderBy("createdAt").reverse().toArray(),
      [],
    ) || [];

  const [showAddForm, setShowAddForm] = useState(false);
  const [localName, setLocalName] = useState("");
  const [localPhone, setLocalPhone] = useState("");
  const [localLabel, setLocalLabel] =
    useState<PersonalContactLabel>("Health Center");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<PersonalContactField, string>>
  >({});
  const [savingLocal, setSavingLocal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const contacts: Contact[] = useMemo(
    () =>
      rawContacts
        .filter(
          (c) =>
            !c.status ||
            c.status.toLowerCase() === "active" ||
            c.status.toLowerCase() === "published",
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          role: c.role || c.facility || t.contacts.communityDirectory,
          phone: c.phone,
          location: c.location || t.contacts.communityDirectory,
          type: c.type || "General",
        })),
    [rawContacts, t.contacts.communityDirectory],
  );

  const contactTypes = useMemo(
    () => ["All", ...Array.from(new Set(contacts.map((c) => c.type)))],
    [contacts],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("All");

  const filteredPersonal = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return personalContacts;
    return personalContacts.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q),
    );
  }, [personalContacts, searchQuery]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((contact) => {
      const matchesType =
        selectedType === "All" || contact.type === selectedType;
      if (!matchesType) return false;
      if (!q) return true;
      return (
        contact.name.toLowerCase().includes(q) ||
        contact.role.toLowerCase().includes(q) ||
        contact.location.toLowerCase().includes(q) ||
        contact.phone.toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, selectedType]);

  const handleSavePersonalContact = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validatePersonalContactInput(
      localName,
      localPhone,
      localLabel,
    );
    if (!validation.valid || !validation.cleaned) {
      setFieldErrors(validation.fieldErrors ?? {});
      if (!validation.fieldErrors?.name && !validation.fieldErrors?.phone) {
        setFormError(
          validation.error || t.contacts.localContacts.validationFallback,
        );
      }
      const firstId =
        validation.firstErrorField === "name"
          ? "local-contact-name"
          : validation.firstErrorField === "phone"
            ? "local-contact-phone"
            : null;
      if (firstId) {
        document.getElementById(firstId)?.focus();
      }
      return;
    }

    setFieldErrors({});
    setSavingLocal(true);
    try {
      await db.personalContacts.add({
        name: validation.cleaned.name,
        phone: validation.cleaned.phone,
        label: validation.cleaned.label,
        createdAt: new Date().toISOString(),
      });
      setLocalName("");
      setLocalPhone("");
      setLocalLabel("Health Center");
      setShowAddForm(false);
      toast.success(t.contacts.localContacts.savedToast);
    } catch (err) {
      console.error("[TALA Local Contacts] Failed to save:", err);
      setFormError(t.contacts.localContacts.saveError);
    } finally {
      setSavingLocal(false);
    }
  };

  const handleConfirmDeletePersonalContact = async (item: PersonalContact) => {
    if (item.id === undefined) return;
    try {
      const { deleted, restore } = await removePersonalContactWithUndo(
        db.personalContacts,
        item,
      );
      setConfirmDeleteId(null);
      if (!deleted) return;
      toast.success(t.contacts.localContacts.deletedToast, {
        duration: 5000,
        action: {
          label: t.common.undo,
          onClick: () => {
            void restore().then((didRestore) => {
              if (didRestore) {
                toast.success(t.contacts.localContacts.restoredToast);
              }
            });
          },
        },
      });
    } catch (err) {
      console.error("[TALA Local Contacts] Failed to delete:", err);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-white">
      <div className="bg-white border-b border-[#E2E8F0] px-4 py-3 space-y-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={t.common.back}
            onClick={onBack}
            className="min-w-[48px] min-h-[48px] -ml-2 flex items-center justify-center rounded-lg hover:bg-[#F8FAFC] text-[#0F172A] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A]">
            {t.contacts.headerTitle}
          </h1>
        </div>

        <search className="relative block">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            inputMode="search"
            maxLength={120}
            aria-label={t.contacts.searchLabel}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.contacts.searchPlaceholder}
            className="w-full min-h-[48px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg pl-10 pr-12 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="min-w-[48px] min-h-[48px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </search>
      </div>

      <div className="flex-1 px-4 py-4 space-y-6">
        <SyncIndicator />

        {/* Device-Only Personal Local Contacts (RA 10173: Never Uploaded) */}
        <section
          aria-label={t.contacts.localContacts.sectionTitle}
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {t.contacts.localContacts.sectionTitle}
                </h2>
                {personalContacts.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] font-semibold text-[#475569]">
                    {personalContacts.length}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1.5">
                <Lock
                  className="w-3 h-3 text-[#0F766E] shrink-0"
                  aria-hidden="true"
                />
                <span>{t.contacts.localContacts.privacyNote}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFormError(null);
                setFieldErrors({});
              }}
              className={`min-h-[48px] min-w-[48px] px-3.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer ${
                showAddForm
                  ? "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]"
                  : "bg-[#0F766E] border-[#0F766E] text-white hover:bg-[#115E59]"
              }`}
            >
              {showAddForm ? (
                <>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.contacts.localContacts.closeForm}</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.contacts.localContacts.addButton}</span>
                </>
              )}
            </button>
          </div>

          {showAddForm && (
            <form
              noValidate
              onSubmit={(e) => void handleSavePersonalContact(e)}
              className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3"
            >
              <div>
                <label
                  htmlFor="local-contact-name"
                  className="block text-xs font-semibold text-[#0F172A] mb-1"
                >
                  {t.contacts.localContacts.nameLabel}
                </label>
                <input
                  id="local-contact-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  maxLength={80}
                  value={localName}
                  onChange={(e) => {
                    setLocalName(e.target.value);
                    setFormError(null);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder={t.contacts.localContacts.namePlaceholder}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? "local-contact-name-error" : undefined
                  }
                  className={`w-full min-h-[48px] px-3.5 rounded-lg bg-white border text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                    fieldErrors.name
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {fieldErrors.name && (
                  <p
                    id="local-contact-name-error"
                    role="alert"
                    className="text-xs font-medium text-[#B91C1C] mt-1"
                  >
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="local-contact-phone"
                  className="block text-xs font-semibold text-[#0F172A] mb-1"
                >
                  {t.contacts.localContacts.phoneLabel}
                </label>
                <input
                  id="local-contact-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={PHONE_MAX_LENGTH}
                  autoComplete="tel"
                  value={localPhone}
                  onChange={(e) => {
                    setLocalPhone(e.target.value);
                    setFormError(null);
                    if (fieldErrors.phone) {
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                    }
                  }}
                  placeholder={t.contacts.localContacts.phonePlaceholder}
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={
                    fieldErrors.phone ? "local-contact-phone-error" : undefined
                  }
                  className={`w-full min-h-[48px] px-3.5 rounded-lg bg-white border text-sm font-mono text-[#0F172A] placeholder:font-sans placeholder:text-[#64748B] transition-colors ${
                    fieldErrors.phone
                      ? "border-[#DC2626] focus:border-[#DC2626]"
                      : "border-[#CBD5E1] focus:border-[#0F766E]"
                  }`}
                />
                {fieldErrors.phone && (
                  <p
                    id="local-contact-phone-error"
                    role="alert"
                    className="text-xs font-medium text-[#B91C1C] mt-1"
                  >
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              <div>
                <p className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  {t.contacts.localContacts.categoryLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {PERSONAL_CONTACT_LABELS.map((option) => {
                    const selected = localLabel === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setLocalLabel(option)}
                        aria-pressed={selected}
                        className={`min-h-[48px] px-3.5 rounded-lg border text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                          selected
                            ? "bg-[#0F766E] text-white border-[#0F766E]"
                            : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8]"
                        }`}
                      >
                        {t.contacts.localContacts.labelNames[option]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingLocal}
                className="w-full min-h-[48px] px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold transition-colors duration-150 cursor-pointer disabled:opacity-60"
              >
                {t.contacts.localContacts.saveButton}
              </button>
            </form>
          )}

          {filteredPersonal.length > 0 ? (
            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {filteredPersonal.map((item) => {
                const dialNumber = sanitizeDialNumber(item.phone);
                const isConfirming =
                  item.id !== undefined && confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id ?? `${item.name}-${item.createdAt}`}
                    className="py-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-[#0F172A] truncate">
                            {item.name}
                          </h3>
                          <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] text-[10px] font-semibold">
                            {t.contacts.localContacts.labelNames[item.label]}
                          </span>
                        </div>
                        <p className="text-xs font-mono font-semibold text-[#0F172A]">
                          {item.phone}
                        </p>
                      </div>

                      {/* Primary 1-tap Call CTA isolated from destructive controls */}
                      <a
                        href={`tel:${dialNumber}`}
                        aria-label={`${t.common.callNow} ${item.name}`}
                        className="min-w-[84px] min-h-[48px] px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors duration-150"
                      >
                        <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t.common.callNow}</span>
                      </a>
                    </div>

                    {/* Separated safe delete control with 2-step inline confirmation */}
                    {isConfirming ? (
                      <div
                        role="alert"
                        className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-xs font-semibold text-[#991B1B] px-1">
                          {t.contacts.localContacts.confirmDeletePrompt}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[48px] min-w-[72px] px-3 rounded-lg bg-white border border-[#E2E8F0] text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleConfirmDeletePersonalContact(item)
                            }
                            className="min-h-[48px] min-w-[72px] px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.common.confirm}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-start">
                        <button
                          type="button"
                          onClick={() =>
                            item.id !== undefined && setConfirmDeleteId(item.id)
                          }
                          aria-label={`${t.contacts.localContacts.deleteAriaPrefix} ${item.name}`}
                          className="min-h-[48px] min-w-[48px] px-2 -ml-2 -my-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.common.remove}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            !showAddForm &&
            !searchQuery && (
              <div className="px-3.5 py-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-xs text-[#475569] leading-relaxed">
                  {t.contacts.localContacts.emptyState}
                </p>
              </div>
            )
          )}
        </section>

        {/* Nationwide Emergency & Health Hotlines Directory */}
        <section aria-label={t.contacts.nationwideHeading} className="space-y-3">
          <h2 className="text-sm font-bold text-[#0F172A]">
            {t.contacts.nationwideHeading}
          </h2>

          <div className="flex flex-wrap gap-2">
            {contactTypes.map((type) => {
              const active = selectedType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedType(type)}
                  className={`min-h-[48px] min-w-[48px] px-3.5 rounded-lg whitespace-nowrap text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                    active
                      ? "bg-[#0F766E] text-white border-[#0F766E]"
                      : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8]"
                  }`}
                >
                  {type === "All" ? t.common.all : type}
                </button>
              );
            })}
          </div>

          {filtered.length > 0 ? (
            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {filtered.map((contact) => {
                const isEmergency = contact.type === "Emergency";
                const is247 = isEmergency || contact.role.includes("24/7");
                const dialHref = `tel:${sanitizeDialNumber(contact.phone)}`;
                return (
                  <div
                    key={contact.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-[#0F172A] truncate">
                          {contact.name}
                        </h3>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            isEmergency
                              ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                              : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]"
                          }`}
                        >
                          {contact.type}
                        </span>
                        {is247 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] font-mono text-[10px] font-semibold">
                            {t.common.open247}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#475569] leading-snug">
                        {contact.role}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                        <span className="font-mono font-semibold text-[#0F172A]">
                          {contact.phone}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                          <MapPin
                            className="w-3 h-3 shrink-0"
                            aria-hidden="true"
                          />
                          {contact.location}
                        </span>
                      </div>
                    </div>

                    <a
                      href={dialHref}
                      aria-label={`${t.common.callNow} ${contact.name}`}
                      className={`min-w-[48px] min-h-[48px] px-3.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold text-white shrink-0 transition-colors duration-150 ${
                        isEmergency
                          ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                          : "bg-[#0F766E] hover:bg-[#115E59]"
                      }`}
                    >
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t.common.callNow}</span>
                    </a>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-10 space-y-1.5">
              <Phone
                className="w-8 h-8 text-[#64748B] mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-[#0F172A]">
                {t.contacts.noContactsTitle}
              </p>
              <p className="text-xs text-[#64748B]">
                {searchQuery || selectedType !== "All"
                  ? t.contacts.tryDifferentSearch
                  : t.contacts.noContactsSynced}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
