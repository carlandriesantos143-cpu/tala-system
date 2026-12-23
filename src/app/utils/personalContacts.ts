import {
  PHONE_MAX_LENGTH,
  hasLetter,
  sanitizeDialNumber,
  stripUnsafeChars,
  validatePhilippinePhone,
} from "./phoneValidation";

export { PHONE_MAX_LENGTH, sanitizeDialNumber, validatePhilippinePhone };

export type PersonalContactLabel =
  | "Health Center"
  | "Hospital"
  | "Family / ICE";

export const PERSONAL_CONTACT_LABELS: readonly PersonalContactLabel[] = [
  "Health Center",
  "Hospital",
  "Family / ICE",
] as const;

export type PersonalContactField = "name" | "phone" | "label";

export interface PersonalContactValidationResult {
  valid: boolean;
  error?: string;
  fieldErrors?: Partial<Record<PersonalContactField, string>>;
  firstErrorField?: PersonalContactField;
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
 * Pure validation helper for device-only `personalContacts` records stored in
 * Dexie IndexedDB (never uploaded to any server).
 *
 * Uses the exact same `validatePhilippinePhone` validator as Admin
 * `ContactsPage.tsx` so resident and staff contact validation stay in lockstep.
 */
export function validatePersonalContactInput(
  name: string,
  phone: string,
  label: string,
): PersonalContactValidationResult {
  const cleanName = stripUnsafeChars(name).replace(/\s+/g, " ").trim();
  const fieldErrors: Partial<Record<PersonalContactField, string>> = {};

  if (cleanName.length < 2) {
    fieldErrors.name =
      "Please enter a contact or facility name (at least 2 characters).";
  } else if (cleanName.length > 80) {
    fieldErrors.name = "Contact name must be 80 characters or fewer.";
  } else if (!hasLetter(cleanName)) {
    fieldErrors.name =
      "Contact name must include letters, not only numbers or symbols.";
  }

  const phoneCheck = validatePhilippinePhone(phone);
  if (!phoneCheck.ok) {
    fieldErrors.phone = phoneCheck.error;
  }

  if (!PERSONAL_CONTACT_LABELS.includes(label as PersonalContactLabel)) {
    fieldErrors.label = "Please choose a valid contact category.";
  }

  const firstErrorField = (["name", "phone", "label"] as const).find((k) =>
    Boolean(fieldErrors[k]),
  );

  if (firstErrorField) {
    return {
      valid: false,
      error: fieldErrors[firstErrorField],
      fieldErrors,
      firstErrorField,
    };
  }

  return {
    valid: true,
    cleaned: {
      name: cleanName,
      phone: (phoneCheck as { ok: true; value: string }).value,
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
