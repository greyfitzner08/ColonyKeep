import { isValidEmail } from "@/lib/email-utils";
import { formatPhoneHref, isValidPhoneNumber } from "@/lib/phone";
import type { PreferredContactMethod } from "@/lib/types";

export interface PreferredContactOption {
  value: PreferredContactMethod;
  label: string;
  subtitle: string;
  inputLabel: string;
  placeholder: string;
  inputType: "tel" | "email";
}

export const PREFERRED_CONTACT_OPTIONS: PreferredContactOption[] = [
  {
    value: "text",
    label: "Text",
    subtitle: "SMS message",
    inputLabel: "Phone number for text messages",
    placeholder: "(919) 555-0148",
    inputType: "tel",
  },
  {
    value: "phone",
    label: "Phone",
    subtitle: "Voice call",
    inputLabel: "Phone number for calls",
    placeholder: "(919) 555-0148",
    inputType: "tel",
  },
  {
    value: "email",
    label: "Email",
    subtitle: "Email message",
    inputLabel: "Email address",
    placeholder: "name@example.org",
    inputType: "email",
  },
];

const METHOD_ORDER: PreferredContactMethod[] = ["text", "phone", "email"];

export function parsePreferredContactMethod(value: unknown): PreferredContactMethod | null {
  if (value === "email" || value === "text" || value === "phone") {
    return value;
  }
  return null;
}

export function parsePreferredContactMethods(value: unknown): PreferredContactMethod[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<PreferredContactMethod>();
  for (const item of value) {
    const parsed = parsePreferredContactMethod(item);
    if (parsed) seen.add(parsed);
  }
  return METHOD_ORDER.filter((method) => seen.has(method));
}

/**
 * Resolves primary + ordered list of selected contact methods (primary first).
 * Guarantees primary is always included in methods when set.
 */
export function resolvePreferredContactSelection(record: {
  preferred_contact_method?: unknown;
  preferred_contact_methods?: unknown;
}): {
  primary: PreferredContactMethod | null;
  methods: PreferredContactMethod[];
} {
  const parsedPrimary = parsePreferredContactMethod(record.preferred_contact_method);
  const parsedMethods = parsePreferredContactMethods(record.preferred_contact_methods);

  const primary = parsedPrimary ?? parsedMethods[0] ?? null;
  if (!primary) {
    return { primary: null, methods: [] };
  }

  const ordered = [
    primary,
    ...parsedMethods.filter((method) => method !== primary),
  ];

  return { primary, methods: ordered };
}

export function methodsRequirePhone(methods: PreferredContactMethod[]): boolean {
  return methods.includes("text") || methods.includes("phone");
}

export function methodsRequireEmail(methods: PreferredContactMethod[]): boolean {
  return methods.includes("email");
}

export function phoneInputLabelForMethods(methods: PreferredContactMethod[]): string {
  const hasText = methods.includes("text");
  const hasPhone = methods.includes("phone");
  if (hasText && hasPhone) return "Phone number (for texts and calls)";
  if (hasText) return "Phone number for text messages";
  return "Phone number for calls";
}

export function preferredContactOption(method: PreferredContactMethod): PreferredContactOption {
  return (
    PREFERRED_CONTACT_OPTIONS.find((option) => option.value === method) ??
    PREFERRED_CONTACT_OPTIONS[0]
  );
}

export function preferredContactLabel(method: PreferredContactMethod): string {
  return preferredContactOption(method).label;
}

export function preferredContactHref(method: PreferredContactMethod, value: string): string {
  const trimmed = value.trim();
  if (method === "email") return `mailto:${trimmed}`;
  if (method === "text") return formatPhoneHref(trimmed, "sms");
  return formatPhoneHref(trimmed, "tel");
}

/**
 * Validates that at least one preferred contact method (plus a primary) is selected
 * and that every required contact detail (phone for text/phone, email for email) is valid.
 * Returns an error message string, or null when valid.
 */
export function validatePreferredContactDetails(input: {
  methods: PreferredContactMethod[];
  primary: PreferredContactMethod | null;
  phone?: string | null;
  email?: string | null;
}): string | null {
  const { methods, primary, phone, email } = input;

  if (methods.length === 0 || !primary || !methods.includes(primary)) {
    return "Select at least one preferred contact method and choose a primary method.";
  }

  if (methodsRequirePhone(methods) && !isValidPhoneNumber(phone)) {
    return "Enter a valid 10-digit phone number (including area code).";
  }

  if (methodsRequireEmail(methods) && !isValidEmail(email ?? "")) {
    return "Enter a valid email address.";
  }

  return null;
}
