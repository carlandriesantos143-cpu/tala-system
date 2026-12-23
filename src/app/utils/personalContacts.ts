export type PersonalContactLabel =
  | "Health Center"
  | "Hospital"
  | "Family / ICE";

export const PERSONAL_CONTACT_LABELS: readonly PersonalContactLabel[] = [
  "Health Center",
  "Hospital",
  "Family / ICE",
] as const;

export interface PersonalContactValidationResult {
  valid: boolean;
  error?: string;
  cleaned?: {
    name: string;
    phone: string;
    label: PersonalContactLabel;
  };
}

export interface PersonalContactRecord {
  id?: number;
  name: string;
  phone: string;
  label: PersonalContactLabel;
  createdAt: string;
}

export interface PersonalContactStore {
  delete: (id: number) => Promise<void>;
  add: (record: Omit<PersonalContactRecord, "id">) => Promise<unknown>;
}

/**
 * Strips non-dialable formatting characters while preserving leading `+`.
 */
export function sanitizeDialNumber(phone: string): string {
  const trimmed = phone.trim();
  const hasLeadingPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/[^0-9]/g, "");
  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
}

/**
 * Pure validation helper for device-only `personalContacts` records stored in
 * Dexie IndexedDB (never uploaded to any server).
 */
export function validatePersonalContactInput(
  name: string,
  phone: string,
  label: string,
): PersonalContactValidationResult {
  const cleanName = name.trim();
  const cleanPhone = phone.trim();
  const dialDigits = cleanPhone.replace(/[^0-9]/g, "");

  if (cleanName.length < 2) {
    return {
      valid: false,
      error: "Please enter a contact or facility name (at least 2 characters).",
    };
  }

  if (cleanName.length > 80) {
    return {
      valid: false,
      error: "Contact name must be 80 characters or fewer.",
    };
  }

  if (dialDigits.length < 3 || dialDigits.length > 15) {
    return {
      valid: false,
      error: "Please enter a valid phone or hotline number (3 to 15 digits).",
    };
  }

  if (!PERSONAL_CONTACT_LABELS.includes(label as PersonalContactLabel)) {
    return {
      valid: false,
      error: "Please choose a valid contact category.",
    };
  }

  return {
    valid: true,
    cleaned: {
      name: cleanName,
      phone: cleanPhone,
      label: label as PersonalContactLabel,
    },
  };
}

/**
 * Deletes a personal contact from local device storage and returns an
 * idempotent `restore()` handler so a 5-second Undo toast can safely recover
 * accidentally removed ICE/clinic contacts without duplicating entries.
 */
export async function removePersonalContactWithUndo(
  store: PersonalContactStore,
  contact: PersonalContactRecord,
): Promise<{ deleted: boolean; restore: () => Promise<boolean> }> {
  if (contact.id === undefined) {
    return {
      deleted: false,
      restore: async () => false,
    };
  }

  const snapshot: Omit<PersonalContactRecord, "id"> = {
    name: contact.name,
    phone: contact.phone,
    label: contact.label,
    createdAt: contact.createdAt,
  };

  await store.delete(contact.id);

  let restored = false;
  return {
    deleted: true,
    restore: async () => {
      if (restored) return false;
      restored = true;
      await store.add(snapshot);
      return true;
    },
  };
}
