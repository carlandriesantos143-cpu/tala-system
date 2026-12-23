/**
 * Lightweight shared string hygiene & Philippine phone validation utilities.
 *
 * Kept intentionally small and separate from admin-only validators so the
 * offline Resident PWA bundle (`MobileContacts.tsx` / `personalContacts.ts`)
 * shares the exact same phone rules as Admin `ContactsPage.tsx` without
 * pulling admin-only form logic into the resident precache.
 */

export const PHONE_MAX_LENGTH = 24;

// ASCII control characters (optionally preserving \n) + Unicode bidi overrides/isolates & BOM
const UNSAFE_INLINE_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const UNSAFE_MULTILINE_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const LETTER_RE = /\p{L}/u;
const LETTER_OR_DIGIT_RE = /[\p{L}\p{N}]/u;

/**
 * Strips invisible ASCII control characters and Unicode bidirectional override
 * characters that can spoof UI display or corrupt exported CSV/audit logs.
 */
export function stripUnsafeChars(
  value: string,
  options?: { preserveNewlines?: boolean },
): string {
  if (!value) return "";
  if (options?.preserveNewlines) {
    return value
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, " ")
      .replace(UNSAFE_MULTILINE_RE, "");
  }
  return value.replace(/\t/g, " ").replace(UNSAFE_INLINE_RE, "");
}

export function hasLetter(value: string): boolean {
  return LETTER_RE.test(value);
}

export function hasLetterOrDigit(value: string): boolean {
  return LETTER_OR_DIGIT_RE.test(value);
}

/**
 * Verifies parentheses in a formatted phone number are properly nested,
 * non-empty, and never nested deeper than 1 level (e.g. `(02) 8651-7800`).
 */
function hasBalancedParentheses(value: string): boolean {
  let depth = 0;
  let charsInside = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "(") {
      if (depth > 0) return false;
      depth = 1;
      charsInside = 0;
    } else if (ch === ")") {
      if (depth !== 1 || charsInside === 0) return false;
      depth = 0;
    } else if (depth === 1) {
      if (/\d/.test(ch)) charsInside++;
    }
  }
  return depth === 0;
}

/**
 * Strips non-dialable formatting characters while preserving a single leading `+`.
 */
export function sanitizeDialNumber(phone: string): string {
  const trimmed = stripUnsafeChars(phone).trim();
  const hasLeadingPlus = trimmed.startsWith("+");
  const digitsOnly = trimmed.replace(/[^0-9]/g, "");
  return hasLeadingPlus && digitsOnly.length > 0 ? `+${digitsOnly}` : digitsOnly;
}

export type PhoneValidationResult =
  | { ok: true; value: string; dialNumber: string }
  | { ok: false; error: string };

/**
 * Strict Philippine & E.164 phone/hotline validator shared by both Admin
 * (`ContactsPage.tsx`) and Resident (`MobileContacts.tsx` / `personalContacts.ts`).
 *
 * Accepts:
 * - 3–4 digit national PH hotlines: `911`, `143`, `1553`, `8888`
 * - PH landlines (7–11 digits): `8651-7800`, `(02) 8651-7800`, `02-8911-5061`
 * - PH mobile numbers: `0917-123-4567` (11 digits), `+63 917 123 4567` (12 digits)
 * - Toll-free / E.164 international numbers (7–15 digits)
 *
 * Rejects:
 * - Letters, HTML/script tags, CSV formula prefixes (`=`, `@`), mid-string `+`
 * - Punctuation-only strings (`"---"`), unmatched parentheses, leading/trailing dashes
 * - Truncated numbers (1–2 or 5–6 digits, invalid `09` / `+639` lengths, >15 digits)
 */
export function validatePhilippinePhone(raw: string): PhoneValidationResult {
  const cleaned = stripUnsafeChars(raw).replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return { ok: false, error: "Phone number is required." };
  }

  if (cleaned.length > PHONE_MAX_LENGTH) {
    return {
      ok: false,
      error: `Phone number must be ${PHONE_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (!/^\+?[\d\s\-().]+$/.test(cleaned)) {
    return {
      ok: false,
      error:
        "Use only numbers, spaces, hyphens, parentheses, or a leading + (e.g. 911, (02) 8651-7800, 0917-123-4567).",
    };
  }

  if (!/^[+(0-9]/.test(cleaned) || !/\d$/.test(cleaned)) {
    return {
      ok: false,
      error:
        "Phone number must start with a digit, '(', or '+' and end with a digit.",
    };
  }

  if (!hasBalancedParentheses(cleaned) || /--|\.\./.test(cleaned)) {
    return {
      ok: false,
      error: "Please check the punctuation in the phone number.",
    };
  }

  const digits = cleaned.replace(/\D/g, "");
  const isInternational = cleaned.startsWith("+");

  if (isInternational) {
    if (digits.startsWith("639")) {
      if (digits.length !== 12) {
        return {
          ok: false,
          error:
            "Philippine mobile numbers starting with +63 9 must have 12 digits (e.g. +63 917 123 4567).",
        };
      }
    } else if (digits.startsWith("63")) {
      if (digits.length < 10 || digits.length > 12) {
        return {
          ok: false,
          error:
            "Philippine numbers starting with +63 must have 10 to 12 digits (e.g. +63 2 8651-7800).",
        };
      }
    } else if (digits.length < 7 || digits.length > 15) {
      return {
        ok: false,
        error:
          "International phone numbers with '+' must have 7 to 15 digits.",
      };
    }
  } else {
    if (digits.startsWith("09")) {
      if (digits.length !== 11) {
        return {
          ok: false,
          error:
            "Philippine mobile numbers starting with 09 must have 11 digits (e.g. 0917-123-4567).",
        };
      }
    } else {
      const isHotline = digits.length === 3 || digits.length === 4;
      const isStandard = digits.length >= 7 && digits.length <= 15;
      if (!isHotline && !isStandard) {
        return {
          ok: false,
          error:
            "Enter a 3–4 digit hotline (e.g. 911, 143, 1553), a 7–11 digit landline, or an 11-digit PH mobile number.",
        };
      }
    }
  }

  const dialNumber = sanitizeDialNumber(cleaned);
  return { ok: true, value: cleaned, dialNumber };
}
