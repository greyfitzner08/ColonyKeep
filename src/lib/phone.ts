/**
 * Formats North American 10-digit (or 11-digit leading-1) phone numbers as
 * `(xxx) xxx-xxxx`, preserving any trailing extension (e.g. `ext 123`).
 * Non-standard or partial inputs are returned trimmed without losing data.
 */
export function formatPhoneNumber(value: string | null | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  const extMatch = trimmed.match(/^(.*?)(?:\s*(?:ext\.?|extension|x|#)\s*(\d+))$/i);
  const main = extMatch ? extMatch[1] : trimmed;
  const ext = extMatch ? extMatch[2] : null;

  const digits = main.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;

  if (ten.length === 10) {
    const formatted = `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
    return ext ? `${formatted} ext ${ext}` : formatted;
  }

  return trimmed;
}

/**
 * Returns true when the value contains a valid phone number (at least 10 digits
 * excluding any trailing extension, up to 15 E.164 digits).
 */
export function isValidPhoneNumber(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const main = trimmed.replace(/\s*(?:ext\.?|extension|x|#)\s*\d+$/i, "");
  const digits = main.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Builds a clean `tel:` or `sms:` href using normalized digits when possible.
 */
export function formatPhoneHref(
  value: string | null | undefined,
  scheme: "tel" | "sms" = "tel"
): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return `${scheme}:`;

  const main = trimmed.replace(/\s*(?:ext\.?|extension|x|#)\s*\d+$/i, "");
  const digits = main.replace(/\D/g, "");
  if (digits.length === 10) return `${scheme}:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `${scheme}:+${digits}`;
  return `${scheme}:${trimmed}`;
}
