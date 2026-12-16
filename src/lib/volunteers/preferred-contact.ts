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

export function parsePreferredContactMethod(value: unknown): PreferredContactMethod | null {
  if (value === "email" || value === "text" || value === "phone") {
    return value;
  }
  return null;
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
  if (method === "text") return `sms:${trimmed}`;
  return `tel:${trimmed}`;
}
