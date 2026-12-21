import { useState, useMemo } from "react";
import { ArrowLeft, Search, Phone, MapPin, X } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../services/localDB";
import { SyncIndicator } from "../../components/shared/SyncIndicator";
import { useLanguage } from "../../context/LanguageContext";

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
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A]">
            {t.contacts.headerTitle}
          </h1>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.contacts.searchPlaceholder}
            className="w-full min-h-[48px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 px-4 py-4 space-y-4">
        <SyncIndicator />

        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 hide-scrollbar">
          {contactTypes.map((type) => {
            const active = selectedType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`min-h-[44px] px-3.5 rounded-lg whitespace-nowrap text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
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
              const dialHref = `tel:${contact.phone.replace(/[^0-9+]/g, "")}`;
              return (
                <div
                  key={contact.id}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-semibold text-[#0F172A] truncate">
                        {contact.name}
                      </h2>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                          isEmergency
                            ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                            : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]"
                        }`}
                      >
                        {contact.type}
                      </span>
                      {isEmergency && (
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
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                        <MapPin className="w-3 h-3 shrink-0" />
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
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>{t.common.callNow}</span>
                  </a>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-10 space-y-1.5">
            <Phone className="w-8 h-8 text-[#94A3B8] mx-auto" />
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
      </div>
    </div>
  );
}
