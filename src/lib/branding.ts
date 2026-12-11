import {
  normalizeIntakeHelpFunnelRules,
  type IntakeHelpFunnelRule,
} from "@/lib/intake/help-funnel";
import {
  normalizeVolunteerSignupSteps,
  type VolunteerSignupStep,
} from "@/lib/volunteers/signup-steps";

export const DEFAULT_APP_NAME = "TNVR Rescue";

/** Default brand teal — matches globals.css --primary. */
export const DEFAULT_PRIMARY_COLOR = "#21966B";
/** Default sidebar — matches prior hardcoded sidebar color. */
export const DEFAULT_SIDEBAR_COLOR = "#142E26";

export interface PlatformBranding {
  app_name: string;
  /** Logo for dark surfaces (sidebar). */
  logo_url: string | null;
  /** Logo for light surfaces (login, public pages). Falls back to logo_url. */
  logo_light_url: string | null;
  /** Uploaded brand font (woff2/woff/ttf/otf). Null keeps the default Inter stack. */
  font_url: string | null;
  primary_color: string;
  sidebar_color: string;
  /** Public Google Calendar iframe embed URL shown on Events. */
  google_calendar_embed_url: string | null;
  /** Intro shown before the public colony request form. */
  intake_about_message: string;
  /** Optional donate button on the colony request intro. */
  intake_donate_url: string | null;
  intake_donate_text: string;
  /** Post-submit resource paths matched to How you can help answers. */
  intake_help_funnel_rules: IntakeHelpFunnelRule[];
  /** Volunteer application steps shown after role selection. */
  volunteer_signup_steps: VolunteerSignupStep[];
  /** Intro shown before the public rescue application. */
  adoption_entrance_about_message: string;
  adoption_entrance_button_text: string;
  adoption_entrance_button_url: string | null;
  adoption_entrance_links: RescueAboutLink[];
}

export interface RescueAboutLink {
  label: string;
  url: string;
}

export const DEFAULT_ENTRANCE_ABOUT_MESSAGE = `<p>Friends of Feral Felines is a 100% volunteer-run nonprofit serving Mecklenburg County. We do not have paid employees.</p><p>This rescue application is for a cat joining the adoption program. An adoption specialist reviews the information and approves or declines entry. Approved cats are added to Adoptable Cats. It is separate from the adoption application, which is for a person who wants to adopt a cat.</p><p>By submitting this rescue application, you agree to receive occasional communications from Friends of Feral Felines via email.</p>`;

export const DEFAULT_INTAKE_DONATE_URL = "https://givebutter.com/mobile-tnvr-clinic-atzvj9";
export const DEFAULT_INTAKE_DONATE_TEXT = "Donate to our mobile clinics";

export const DEFAULT_INTAKE_ABOUT_MESSAGE = `Friends of Feral Felines is a 100% volunteer-run nonprofit serving Mecklenburg County. We do not have paid employees.

If you are reporting 5 or fewer cats, we will reach out with Trap School dates. You are welcome to come learn how to TNVR (trap, spay-neuter, vaccinate, and return) community cats yourself. We offer training, can help with financial assistance, and lend humane traps and other equipment.

We are here to help. Our volunteers cannot do this work alone, and we need neighbors to take part. Start today: log your case, and talk with neighbors, coworkers, family, and friends about helping with the TNVR work or with a donation.

By submitting a request for help, you agree to receive occasional communications from Friends of Feral Felines via email.`;

export function defaultPlatformBranding(): PlatformBranding {
  return {
    app_name: DEFAULT_APP_NAME,
    logo_url: null,
    logo_light_url: null,
    font_url: null,
    primary_color: DEFAULT_PRIMARY_COLOR,
    sidebar_color: DEFAULT_SIDEBAR_COLOR,
    google_calendar_embed_url: null,
    intake_about_message: DEFAULT_INTAKE_ABOUT_MESSAGE,
    intake_donate_url: DEFAULT_INTAKE_DONATE_URL,
    intake_donate_text: DEFAULT_INTAKE_DONATE_TEXT,
    intake_help_funnel_rules: [],
    volunteer_signup_steps: [],
    adoption_entrance_about_message: DEFAULT_ENTRANCE_ABOUT_MESSAGE,
    adoption_entrance_button_text: "",
    adoption_entrance_button_url: null,
    adoption_entrance_links: [],
  };
}

const MAX_RESCUE_LINKS = 8;
const MAX_RESCUE_LINK_LABEL = 80;

export function normalizeRescueAboutLinks(value: unknown): RescueAboutLink[] {
  if (!Array.isArray(value)) return [];
  const links: RescueAboutLink[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const label =
      "label" in entry && typeof entry.label === "string" ? entry.label.trim() : "";
    const rawUrl = "url" in entry && typeof entry.url === "string" ? entry.url : "";
    const url = normalizePublicHttpsUrl(rawUrl);
    if (!label || !url) continue;
    links.push({ label: label.slice(0, MAX_RESCUE_LINK_LABEL), url });
    if (links.length >= MAX_RESCUE_LINKS) break;
  }
  return links;
}

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{6})$/;

export function isValidHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(
  value: string | null | undefined,
  fallback: string
): string {
  if (!isValidHexColor(value)) return fallback;
  return `#${value.trim().slice(1).toUpperCase()}`;
}

/**
 * Normalize a pasted Google Calendar embed value into an https iframe src.
 * Accepts a bare embed URL or full iframe HTML from Google Calendar settings.
 * Returns null for empty input, undefined when the value is invalid.
 */
export function normalizeGoogleCalendarEmbedUrl(
  value: string | null | undefined
): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  let trimmed = value.trim();
  if (!trimmed) return null;

  const iframeSrc = trimmed.match(/src\s*=\s*["']([^"']+)["']/i)?.[1];
  if (iframeSrc) trimmed = iframeSrc.trim();

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return undefined;
    const host = url.hostname.toLowerCase();
    if (host !== "calendar.google.com" && host !== "www.google.com") return undefined;
    if (!url.pathname.includes("/calendar/embed")) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Accept an https URL, or null when empty. Undefined means the value is invalid. */
export function normalizePublicHttpsUrl(
  value: string | null | undefined
): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  let trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    trimmed = `https://${trimmed.replace(/^\/+/, "")}`;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function normalizePlatformBranding(
  row:
    | {
        app_name?: string | null;
        logo_url?: string | null;
        logo_light_url?: string | null;
        font_url?: string | null;
        primary_color?: string | null;
        sidebar_color?: string | null;
        google_calendar_embed_url?: string | null;
        intake_about_message?: string | null;
        intake_donate_url?: string | null;
        intake_donate_text?: string | null;
        intake_help_funnel_rules?: unknown;
        volunteer_signup_steps?: unknown;
        adoption_entrance_about_message?: string | null;
        adoption_entrance_button_text?: string | null;
        adoption_entrance_button_url?: string | null;
        adoption_entrance_links?: unknown;
      }
    | null
    | undefined
): PlatformBranding {
  const name = row?.app_name?.trim();
  const logo = row?.logo_url?.trim();
  const logoLight = row?.logo_light_url?.trim();
  const font = normalizeBrandFontUrl(row?.font_url);
  const calendarEmbed = normalizeGoogleCalendarEmbedUrl(row?.google_calendar_embed_url);
  const donateUrl = normalizePublicHttpsUrl(row?.intake_donate_url);
  const about = row?.intake_about_message?.trim();
  const entranceAbout = row?.adoption_entrance_about_message?.trim();
  const donateText = row?.intake_donate_text?.trim();
  const entranceButtonUrl = normalizePublicHttpsUrl(row?.adoption_entrance_button_url);
  const entranceButtonText = row?.adoption_entrance_button_text?.trim() ?? "";
  return {
    app_name: name || DEFAULT_APP_NAME,
    logo_url: logo || null,
    logo_light_url: logoLight || null,
    font_url: font === undefined ? null : font,
    primary_color: normalizeHexColor(row?.primary_color, DEFAULT_PRIMARY_COLOR),
    sidebar_color: normalizeHexColor(row?.sidebar_color, DEFAULT_SIDEBAR_COLOR),
    google_calendar_embed_url: calendarEmbed === undefined ? null : calendarEmbed,
    intake_about_message: about || DEFAULT_INTAKE_ABOUT_MESSAGE,
    intake_donate_url:
      donateUrl === undefined ? DEFAULT_INTAKE_DONATE_URL : donateUrl,
    intake_donate_text: donateText ?? "",
    intake_help_funnel_rules: normalizeIntakeHelpFunnelRules(row?.intake_help_funnel_rules),
    volunteer_signup_steps: normalizeVolunteerSignupSteps(row?.volunteer_signup_steps),
    adoption_entrance_about_message: entranceAbout || DEFAULT_ENTRANCE_ABOUT_MESSAGE,
    adoption_entrance_button_text: entranceButtonText.slice(0, 80),
    adoption_entrance_button_url: entranceButtonUrl === undefined ? null : entranceButtonUrl,
    adoption_entrance_links: normalizeRescueAboutLinks(row?.adoption_entrance_links),
  };
}

/** Pick the best logo URL for a given surface. */
export function brandingLogoForSurface(
  branding: Pick<PlatformBranding, "logo_url" | "logo_light_url">,
  surface: "light" | "dark"
): string | null {
  if (surface === "light") {
    return branding.logo_light_url || branding.logo_url;
  }
  return branding.logo_url || branding.logo_light_url;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export function hexToHsl(hex: string): HslColor | null {
  const normalized = normalizeHexColor(hex, "");
  if (!normalized) return null;
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / delta) % 6;
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslChannels(h: number, s: number, l: number): string {
  return `${Math.round(h)} ${Math.round(clamp(s, 0, 100))}% ${Math.round(clamp(l, 0, 100))}%`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** CSS font-family name used when a custom brand font is uploaded. */
export const BRAND_FONT_FAMILY = "PlatformBrand";

const BRAND_FONT_EXTENSIONS = new Set(["woff2", "woff", "ttf", "otf"]);

export function brandFontExtension(fileNameOrUrl: string | null | undefined): string | null {
  if (!fileNameOrUrl) return null;
  const clean = fileNameOrUrl.split("?")[0]?.split("#")[0] ?? "";
  const extension = clean.split(".").pop()?.toLowerCase() ?? "";
  return BRAND_FONT_EXTENSIONS.has(extension) ? extension : null;
}

export function brandFontFormat(fileNameOrUrl: string | null | undefined): string | null {
  const extension = brandFontExtension(fileNameOrUrl);
  if (extension === "ttf") return "truetype";
  if (extension === "otf") return "opentype";
  return extension;
}

export function isAllowedBrandFontFile(file: Pick<File, "name" | "type" | "size">): string | null {
  if (file.size > 5 * 1024 * 1024) return "Font must be 5 MB or smaller.";
  const extension = brandFontExtension(file.name);
  if (!extension) return "Choose a font file (WOFF2, WOFF, TTF, or OTF).";
  const type = file.type.trim().toLowerCase();
  if (
    type &&
    !type.startsWith("font/") &&
    type !== "application/font-woff" &&
    type !== "application/font-woff2" &&
    type !== "application/x-font-ttf" &&
    type !== "application/x-font-otf" &&
    type !== "application/octet-stream"
  ) {
    return "Choose a font file (WOFF2, WOFF, TTF, or OTF).";
  }
  return null;
}

/** Accept an https font URL, or null when empty. Undefined means the value is invalid. */
export function normalizeBrandFontUrl(
  value: string | null | undefined
): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    if (!brandFontExtension(url.pathname)) return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

export function brandingFontFaceCss(fontUrl: string | null | undefined): string | null {
  const normalized = normalizeBrandFontUrl(fontUrl);
  if (!normalized) return null;
  const format = brandFontFormat(normalized);
  const formatHint = format ? ` format('${format}')` : "";
  return `@font-face{font-family:'${BRAND_FONT_FAMILY}';src:url(${JSON.stringify(normalized)})${formatHint};font-display:swap;font-weight:100 900;font-style:normal;}`;
}

export function brandingFontCssVars(
  branding: Partial<Pick<PlatformBranding, "font_url">>
): Record<string, string> {
  if (normalizeBrandFontUrl(branding.font_url)) {
    return {
      "--font-sans": `'${BRAND_FONT_FAMILY}', var(--font-inter), Inter, system-ui, sans-serif`,
    };
  }
  return {
    "--font-sans": "var(--font-inter), Inter, system-ui, sans-serif",
  };
}

/** CSS custom properties (HSL channel form) derived from branding colors. */
export function brandingThemeCssVars(
  branding: Pick<PlatformBranding, "primary_color" | "sidebar_color"> &
    Partial<Pick<PlatformBranding, "font_url">>
): Record<string, string> {
  const primary = hexToHsl(branding.primary_color) ?? hexToHsl(DEFAULT_PRIMARY_COLOR)!;
  const sidebar = hexToHsl(branding.sidebar_color) ?? hexToHsl(DEFAULT_SIDEBAR_COLOR)!;
  const hue = primary.h;
  const primaryForeground = primary.l > 55 ? "0 0% 10%" : "0 0% 100%";
  const sidebarForeground =
    sidebar.l > 55 ? hslChannels(sidebar.h, 25, 15) : hslChannels(sidebar.h, 20, 90);
  const sidebarAccentL = sidebar.l > 55 ? clamp(sidebar.l - 8, 0, 100) : clamp(sidebar.l + 6, 0, 100);
  const sidebarBorderL = sidebar.l > 55 ? clamp(sidebar.l - 12, 0, 100) : clamp(sidebar.l + 8, 0, 100);

  return {
    "--primary": hslChannels(primary.h, primary.s, primary.l),
    "--primary-foreground": primaryForeground,
    "--ring": hslChannels(primary.h, primary.s, primary.l),
    "--secondary": hslChannels(hue, Math.min(primary.s, 30), 94),
    "--secondary-foreground": hslChannels(hue, Math.min(primary.s, 40), 15),
    "--muted": hslChannels(hue, Math.min(primary.s, 20), 96),
    "--muted-foreground": hslChannels(hue, Math.min(primary.s, 15), 45),
    "--accent": hslChannels(hue, Math.min(primary.s, 40), 92),
    "--accent-foreground": hslChannels(hue, Math.min(primary.s, 40), 15),
    "--border": hslChannels(hue, Math.min(primary.s, 20), 88),
    "--input": hslChannels(hue, Math.min(primary.s, 20), 88),
    "--foreground": hslChannels(hue, Math.min(primary.s, 40), 10),
    "--sidebar": hslChannels(sidebar.h, sidebar.s, sidebar.l),
    "--sidebar-foreground": sidebarForeground,
    "--sidebar-accent": hslChannels(sidebar.h, sidebar.s, sidebarAccentL),
    "--sidebar-border": hslChannels(sidebar.h, Math.min(sidebar.s, 35), sidebarBorderL),
    ...brandingFontCssVars(branding),
  };
}

export function brandingThemeStyle(
  branding: Pick<PlatformBranding, "primary_color" | "sidebar_color"> &
    Partial<Pick<PlatformBranding, "font_url">>
): Record<string, string> {
  return brandingThemeCssVars(branding);
}
