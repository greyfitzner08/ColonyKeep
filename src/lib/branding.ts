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
  /** Body/text brand font (woff2/woff/ttf/otf). Null keeps Inter. */
  font_url: string | null;
  /** Headline brand font for page titles / h1. Falls back to body, then Inter. */
  font_heading_url: string | null;
  /** Subheading brand font for section titles / h2–h3. Falls back to heading, then body. */
  font_subheading_url: string | null;
  /** Uploaded fonts kept for reuse across body/heading/subheading roles. */
  font_library: BrandFontAsset[];
  primary_color: string;
  sidebar_color: string;
  /** Optional accent theme color. Null derives accent from primary. */
  accent_color: string | null;
  /** Optional secondary theme color. Null derives secondary from primary. */
  secondary_color: string | null;
  /** Extra named brand colors exposed as --brand-* CSS variables. */
  brand_colors: BrandColorSwatch[];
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

/** A saved brand font that can be assigned to any typography role. */
export interface BrandFontAsset {
  id: string;
  name: string;
  url: string;
  created_at: string;
}

/** Extra named brand color kept in the palette. */
export interface BrandColorSwatch {
  id: string;
  name: string;
  color: string;
}

const MAX_FONT_LIBRARY = 40;
const MAX_FONT_NAME = 80;
const MAX_BRAND_COLORS = 12;
const MAX_BRAND_COLOR_NAME = 40;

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
    font_heading_url: null,
    font_subheading_url: null,
    font_library: [],
    primary_color: DEFAULT_PRIMARY_COLOR,
    sidebar_color: DEFAULT_SIDEBAR_COLOR,
    accent_color: null,
    secondary_color: null,
    brand_colors: [],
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

/** Null/empty clears optional colors. Invalid values are treated as unset. */
export function normalizeOptionalHexColor(
  value: string | null | undefined
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!isValidHexColor(withHash)) return null;
  return normalizeHexColor(withHash, withHash);
}

export function brandColorSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return slug || "color";
}

export function createBrandColorSwatch(input: {
  id?: string;
  name?: string | null;
  color: string;
}): BrandColorSwatch | null {
  const color = normalizeOptionalHexColor(input.color);
  if (!color) return null;
  const name = (input.name?.trim() || color).slice(0, MAX_BRAND_COLOR_NAME);
  return {
    id: input.id?.trim() || `color_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    color,
  };
}

export function normalizeBrandColors(value: unknown): BrandColorSwatch[] {
  if (!Array.isArray(value)) return [];
  const colors: BrandColorSwatch[] = [];
  const seenSlugs = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const swatch = createBrandColorSwatch({
      id: "id" in entry && typeof entry.id === "string" ? entry.id : undefined,
      name: "name" in entry && typeof entry.name === "string" ? entry.name : undefined,
      color: "color" in entry && typeof entry.color === "string" ? entry.color : "",
    });
    if (!swatch) continue;
    let slug = brandColorSlug(swatch.name);
    let suffix = 2;
    while (seenSlugs.has(slug)) {
      slug = `${brandColorSlug(swatch.name)}-${suffix}`;
      suffix += 1;
    }
    seenSlugs.add(slug);
    colors.push(swatch);
    if (colors.length >= MAX_BRAND_COLORS) break;
  }
  return colors;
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
        font_heading_url?: string | null;
        font_subheading_url?: string | null;
        font_library?: unknown;
        primary_color?: string | null;
        sidebar_color?: string | null;
        accent_color?: string | null;
        secondary_color?: string | null;
        brand_colors?: unknown;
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
  const fontHeading = normalizeBrandFontUrl(row?.font_heading_url);
  const fontSubheading = normalizeBrandFontUrl(row?.font_subheading_url);
  const fontBodyUrl = font === undefined ? null : font;
  const fontHeadingUrl = fontHeading === undefined ? null : fontHeading;
  const fontSubheadingUrl = fontSubheading === undefined ? null : fontSubheading;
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
    font_url: fontBodyUrl,
    font_heading_url: fontHeadingUrl,
    font_subheading_url: fontSubheadingUrl,
    font_library: normalizeFontLibrary(row?.font_library, [
      fontBodyUrl,
      fontHeadingUrl,
      fontSubheadingUrl,
    ]),
    primary_color: normalizeHexColor(row?.primary_color, DEFAULT_PRIMARY_COLOR),
    sidebar_color: normalizeHexColor(row?.sidebar_color, DEFAULT_SIDEBAR_COLOR),
    accent_color: normalizeOptionalHexColor(row?.accent_color),
    secondary_color: normalizeOptionalHexColor(row?.secondary_color),
    brand_colors: normalizeBrandColors(row?.brand_colors),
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

export type BrandFontRole = "body" | "heading" | "subheading";

/** CSS font-family names used when custom brand fonts are uploaded. */
export const BRAND_FONT_FAMILIES: Record<BrandFontRole, string> = {
  body: "PlatformBrandBody",
  heading: "PlatformBrandHeading",
  subheading: "PlatformBrandSubheading",
};

/** @deprecated Prefer BRAND_FONT_FAMILIES.body */
export const BRAND_FONT_FAMILY = BRAND_FONT_FAMILIES.body;

const DEFAULT_FONT_STACK = "var(--font-inter), Inter, system-ui, sans-serif";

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

export function brandFontDisplayName(urlOrName: string | null | undefined): string {
  if (!urlOrName?.trim()) return "Custom font";
  const raw = urlOrName.trim();
  const file = raw.includes("/") ? raw.split("/").pop()?.split("?")[0] || raw : raw;
  const withoutExt = file.replace(/\.(woff2|woff|ttf|otf)$/i, "");
  const cleaned = withoutExt
    .replace(/^font-(body|heading|subheading)-/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return (cleaned || file).slice(0, MAX_FONT_NAME);
}

export function createBrandFontAsset(input: {
  name?: string | null;
  url: string;
  id?: string;
  created_at?: string;
}): BrandFontAsset | null {
  const url = normalizeBrandFontUrl(input.url);
  if (!url) return null;
  const name = (input.name?.trim() || brandFontDisplayName(url)).slice(0, MAX_FONT_NAME);
  return {
    id: input.id?.trim() || `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    url,
    created_at: input.created_at || new Date().toISOString(),
  };
}

/** Normalize saved fonts and ensure currently assigned role URLs are always available. */
export function normalizeFontLibrary(
  value: unknown,
  seedUrls: Array<string | null | undefined> = []
): BrandFontAsset[] {
  const byUrl = new Map<string, BrandFontAsset>();

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (!entry || typeof entry !== "object") continue;
      const asset = createBrandFontAsset({
        id: "id" in entry && typeof entry.id === "string" ? entry.id : undefined,
        name: "name" in entry && typeof entry.name === "string" ? entry.name : undefined,
        url: "url" in entry && typeof entry.url === "string" ? entry.url : "",
        created_at:
          "created_at" in entry && typeof entry.created_at === "string"
            ? entry.created_at
            : undefined,
      });
      if (!asset) continue;
      if (!byUrl.has(asset.url)) byUrl.set(asset.url, asset);
      if (byUrl.size >= MAX_FONT_LIBRARY) break;
    }
  }

  for (const seed of seedUrls) {
    if (byUrl.size >= MAX_FONT_LIBRARY) break;
    const asset = createBrandFontAsset({ url: seed ?? "" });
    if (!asset || byUrl.has(asset.url)) continue;
    byUrl.set(asset.url, asset);
  }

  return Array.from(byUrl.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

export function upsertFontLibraryAsset(
  library: BrandFontAsset[],
  input: { name?: string | null; url: string; id?: string; created_at?: string }
): BrandFontAsset[] {
  const asset = createBrandFontAsset(input);
  if (!asset) return normalizeFontLibrary(library);
  const without = library.filter((entry) => entry.url !== asset.url && entry.id !== asset.id);
  return normalizeFontLibrary([asset, ...without]);
}

export function removeFontLibraryAsset(
  library: BrandFontAsset[],
  idOrUrl: string
): BrandFontAsset[] {
  const key = idOrUrl.trim();
  return library.filter((entry) => entry.id !== key && entry.url !== key);
}

/** Storage object path inside the public branding bucket, if the URL is one of ours. */
export function brandingStoragePathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const marker = "/storage/v1/object/public/branding/";
    const index = parsed.pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(parsed.pathname.slice(index + marker.length));
    return path || null;
  } catch {
    return null;
  }
}

export type BrandingFonts = Partial<
  Pick<PlatformBranding, "font_url" | "font_heading_url" | "font_subheading_url">
>;

/**
 * Limit brand faces to letters/digits so punctuation (hyphens in CASE-00042, #, etc.)
 * falls through to the next font in the stack. Display fonts like Sergio Trendy often
 * map missing/special glyphs incorrectly instead of leaving them unset.
 */
const BRAND_FONT_UNICODE_RANGE =
  "U+0030-0039,U+0041-005A,U+0061-007A,U+00C0-00D6,U+00D8-00F6,U+00F8-00FF,U+0100-024F";

function fontFaceRule(family: string, fontUrl: string): string {
  const format = brandFontFormat(fontUrl);
  const formatHint = format ? ` format('${format}')` : "";
  return `@font-face{font-family:'${family}';src:url(${JSON.stringify(fontUrl)})${formatHint};font-display:swap;font-weight:100 900;font-style:normal;unicode-range:${BRAND_FONT_UNICODE_RANGE};}`;
}

function quotedFamily(family: string): string {
  return `'${family}'`;
}

function fontStack(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(", ");
}

export function brandingFontFaceCss(
  brandingOrUrl: BrandingFonts | string | null | undefined
): string | null {
  // Legacy single-URL call sites still work.
  if (typeof brandingOrUrl === "string" || brandingOrUrl == null) {
    const normalized = normalizeBrandFontUrl(brandingOrUrl);
    if (!normalized) return null;
    return fontFaceRule(BRAND_FONT_FAMILIES.body, normalized);
  }

  const rules: string[] = [];
  const body = normalizeBrandFontUrl(brandingOrUrl.font_url);
  const heading = normalizeBrandFontUrl(brandingOrUrl.font_heading_url);
  const subheading = normalizeBrandFontUrl(brandingOrUrl.font_subheading_url);

  if (body) rules.push(fontFaceRule(BRAND_FONT_FAMILIES.body, body));
  if (heading) rules.push(fontFaceRule(BRAND_FONT_FAMILIES.heading, heading));
  if (subheading) rules.push(fontFaceRule(BRAND_FONT_FAMILIES.subheading, subheading));

  return rules.length > 0 ? rules.join("") : null;
}

export function brandingFontCssVars(branding: BrandingFonts = {}): Record<string, string> {
  const body = normalizeBrandFontUrl(branding.font_url) ? BRAND_FONT_FAMILIES.body : null;
  const heading = normalizeBrandFontUrl(branding.font_heading_url)
    ? BRAND_FONT_FAMILIES.heading
    : null;
  const subheading = normalizeBrandFontUrl(branding.font_subheading_url)
    ? BRAND_FONT_FAMILIES.subheading
    : null;

  const bodyStack = fontStack(body ? quotedFamily(body) : null, DEFAULT_FONT_STACK);
  const headingStack = fontStack(
    heading ? quotedFamily(heading) : null,
    body ? quotedFamily(body) : null,
    DEFAULT_FONT_STACK
  );
  const subheadingStack = fontStack(
    subheading ? quotedFamily(subheading) : null,
    heading ? quotedFamily(heading) : null,
    body ? quotedFamily(body) : null,
    DEFAULT_FONT_STACK
  );

  return {
    "--font-sans": bodyStack,
    "--font-heading": headingStack,
    "--font-subheading": subheadingStack,
  };
}

export type BrandingThemeColors = Pick<PlatformBranding, "primary_color" | "sidebar_color"> &
  Partial<Pick<PlatformBranding, "accent_color" | "secondary_color" | "brand_colors">>;

const WHITE: HslColor = { h: 0, s: 0, l: 100 };
const NEAR_BLACK: HslColor = { h: 0, s: 0, l: 10 };
const WCAG_AA_TEXT = 4.5;
/** Non-text UI graphics (icons, notification dots) — WCAG 1.4.11 */
const WCAG_AA_UI = 3;

function srgbChannelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: HslColor): number {
  const { r, g, b } = hslToRgb(color);
  const R = srgbChannelToLinear(r);
  const G = srgbChannelToLinear(g);
  const B = srgbChannelToLinear(b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrastRatio(a: HslColor, b: HslColor): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function hslToRgb(color: HslColor): { r: number; g: number; b: number } {
  const h = ((color.h % 360) + 360) % 360;
  const s = clamp(color.s, 0, 100) / 100;
  const l = clamp(color.l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

/** Prefer white or near-black text that meets WCAG AA against the fill. */
function accessibleForeground(fill: HslColor): string {
  return contrastRatio(fill, WHITE) >= contrastRatio(fill, NEAR_BLACK)
    ? "0 0% 100%"
    : hslChannels(NEAR_BLACK.h, NEAR_BLACK.s, NEAR_BLACK.l);
}

function ensureContrastOnWhite(color: HslColor, minRatio = WCAG_AA_TEXT): HslColor {
  let next = { ...color };
  let guard = 0;
  while (contrastRatio(next, WHITE) < minRatio && next.l > 4 && guard < 40) {
    next = { ...next, l: next.l - 2 };
    guard += 1;
  }
  if (contrastRatio(next, WHITE) < minRatio) {
    next = { ...next, s: clamp(next.s + 8, 0, 100) };
  }
  return next;
}

function meetsAllContrasts(color: HslColor, backgrounds: HslColor[], minRatio: number): boolean {
  return backgrounds.every((bg) => contrastRatio(color, bg) >= minRatio);
}

/**
 * Adjust lightness so a UI indicator stays visible against dark chrome and active rows.
 * Prefers lightening (attention dots on dark sidebars); falls back to white if needed.
 */
function ensureUiIndicatorContrast(
  candidate: HslColor,
  backgrounds: HslColor[],
  minRatio = WCAG_AA_UI
): HslColor {
  let next: HslColor = {
    ...candidate,
    s: clamp(Math.max(candidate.s, 75), 0, 100),
    l: clamp(Math.max(candidate.l, 52), 0, 100),
  };
  if (meetsAllContrasts(next, backgrounds, minRatio)) return next;

  let guard = 0;
  while (!meetsAllContrasts(next, backgrounds, minRatio) && next.l < 96 && guard < 50) {
    next = { ...next, l: next.l + 2 };
    guard += 1;
  }
  if (meetsAllContrasts(next, backgrounds, minRatio)) return next;

  next = { ...candidate, s: clamp(Math.max(candidate.s, 75), 0, 100), l: clamp(candidate.l, 0, 48) };
  guard = 0;
  while (!meetsAllContrasts(next, backgrounds, minRatio) && next.l > 4 && guard < 50) {
    next = { ...next, l: next.l - 2 };
    guard += 1;
  }
  if (meetsAllContrasts(next, backgrounds, minRatio)) return next;

  return WHITE;
}

function softSurface(base: HslColor, lightness = 95, saturationScale = 0.35): HslColor {
  return {
    h: base.h,
    s: clamp(base.s * saturationScale, 8, 55),
    l: lightness,
  };
}

function softBorder(base: HslColor): HslColor {
  return {
    h: base.h,
    s: clamp(base.s * 0.45, 10, 55),
    l: 78,
  };
}

function softForeground(base: HslColor, surface: HslColor): HslColor {
  let next = { ...base, l: clamp(base.l, 18, 42), s: clamp(base.s, 35, 85) };
  let guard = 0;
  while (contrastRatio(next, surface) < WCAG_AA_TEXT && next.l > 8 && guard < 40) {
    next = { ...next, l: next.l - 2 };
    guard += 1;
  }
  return next;
}

/**
 * Solid brand tone for fills/buttons/links.
 * Preserves hue; darkens until white text meets AA so `bg-primary` and `text-primary`
 * share one accessible token.
 */
function solidTone(base: HslColor): { fill: HslColor; foreground: string } {
  let fill = { ...base };
  if (contrastRatio(fill, WHITE) < WCAG_AA_TEXT) {
    fill = ensureContrastOnWhite(fill, WCAG_AA_TEXT);
  }
  return { fill, foreground: accessibleForeground(fill) };
}

function toneVars(prefix: string, base: HslColor): Record<string, string> {
  const solid = solidTone(base);
  const muted = softSurface(base);
  const mutedFg = softForeground(base, muted);
  const border = softBorder(base);
  return {
    [`--${prefix}`]: hslChannels(solid.fill.h, solid.fill.s, solid.fill.l),
    [`--${prefix}-foreground`]: solid.foreground,
    [`--${prefix}-muted`]: hslChannels(muted.h, muted.s, muted.l),
    [`--${prefix}-muted-foreground`]: hslChannels(mutedFg.h, mutedFg.s, mutedFg.l),
    [`--${prefix}-border`]: hslChannels(border.h, border.s, border.l),
  };
}

function hueInRange(h: number, min: number, max: number): boolean {
  if (min <= max) return h >= min && h <= max;
  return h >= min || h <= max;
}

function pickPaletteColor(
  colors: HslColor[],
  minHue: number,
  maxHue: number
): HslColor | null {
  return colors.find((color) => hueInRange(color.h, minHue, maxHue)) ?? null;
}

function brandingPaletteCssVars(brandColors: BrandColorSwatch[] | undefined): Record<string, string> {
  const vars: Record<string, string> = {};
  const seen = new Set<string>();
  (brandColors ?? []).forEach((swatch, index) => {
    const hsl = hexToHsl(swatch.color);
    if (!hsl) return;
    const solid = solidTone(hsl);
    let slug = brandColorSlug(swatch.name);
    let suffix = 2;
    while (seen.has(slug)) {
      slug = `${brandColorSlug(swatch.name)}-${suffix}`;
      suffix += 1;
    }
    seen.add(slug);
    const channels = hslChannels(solid.fill.h, solid.fill.s, solid.fill.l);
    vars[`--brand-${slug}`] = channels;
    vars[`--brand-${slug}-foreground`] = solid.foreground;
    vars[`--brand-${index + 1}`] = channels;
    vars[`--brand-${index + 1}-foreground`] = solid.foreground;
  });
  return vars;
}

/** CSS custom properties (HSL channel form) derived from branding colors with WCAG AA contrast. */
export function brandingThemeCssVars(
  branding: BrandingThemeColors & BrandingFonts
): Record<string, string> {
  const primaryBase = hexToHsl(branding.primary_color) ?? hexToHsl(DEFAULT_PRIMARY_COLOR)!;
  const sidebarBase = hexToHsl(branding.sidebar_color) ?? hexToHsl(DEFAULT_SIDEBAR_COLOR)!;
  const accentBase =
    (branding.accent_color ? hexToHsl(branding.accent_color) : null) ?? primaryBase;
  const secondaryBase =
    (branding.secondary_color ? hexToHsl(branding.secondary_color) : null) ??
    softSurface(primaryBase, 94, 0.3);

  const paletteHsl = (branding.brand_colors ?? [])
    .map((swatch) => hexToHsl(swatch.color))
    .filter((color): color is HslColor => Boolean(color));

  const warningBase =
    pickPaletteColor(paletteHsl, 15, 55) ??
    ({ h: 32, s: 90, l: 48 } satisfies HslColor);
  const highlightBase =
    pickPaletteColor(paletteHsl, 250, 310) ??
    ({ h: accentBase.h, s: clamp(accentBase.s, 45, 80), l: clamp(accentBase.l, 28, 48) } satisfies HslColor);
  const infoBase =
    pickPaletteColor(paletteHsl, 175, 220) ??
    primaryBase;
  const successBase =
    pickPaletteColor(paletteHsl, 95, 165) ??
    ({ h: 152, s: clamp(primaryBase.s, 40, 70), l: 32 } satisfies HslColor);

  const primarySolid = solidTone(primaryBase);
  const accentMuted = softSurface(accentBase, 92, 0.4);
  const accentMutedFg = softForeground(accentBase, accentMuted);
  const secondarySolid = solidTone(secondaryBase);
  const secondaryIsSoft = secondaryBase.l >= 85;
  const secondaryFill = secondaryIsSoft ? softSurface(primaryBase, 94, 0.28) : secondarySolid.fill;
  const secondaryFgColor = secondaryIsSoft
    ? softForeground(primaryBase, secondaryFill)
    : null;
  const secondaryForeground = secondaryFgColor
    ? hslChannels(secondaryFgColor.h, secondaryFgColor.s, secondaryFgColor.l)
    : secondarySolid.foreground;

  const muted = softSurface(primaryBase, 96, 0.22);
  const mutedFg = softForeground(
    { h: primaryBase.h, s: Math.min(primaryBase.s, 25), l: 40 },
    muted
  );
  const border = softBorder(primaryBase);
  const foreground = ensureContrastOnWhite({
    h: primaryBase.h,
    s: Math.min(primaryBase.s, 35),
    l: 12,
  });

  const sidebarSolid = solidTone(sidebarBase);
  const sidebarAccent =
    sidebarBase.l > 55
      ? { ...sidebarBase, l: clamp(sidebarBase.l - 8, 0, 100) }
      : { ...sidebarBase, l: clamp(sidebarBase.l + 8, 0, 100) };
  const sidebarBorder =
    sidebarBase.l > 55
      ? { ...sidebarBase, l: clamp(sidebarBase.l - 12, 0, 100), s: Math.min(sidebarBase.s, 35) }
      : { ...sidebarBase, l: clamp(sidebarBase.l + 10, 0, 100), s: Math.min(sidebarBase.s, 35) };

  const destructiveBase = { h: 0, s: 72, l: 42 } satisfies HslColor;

  // Attention dots must read on the dark sidebar and on the active primary row.
  const sidebarIndicator = ensureUiIndicatorContrast(warningBase, [
    sidebarSolid.fill,
    sidebarAccent,
    primarySolid.fill,
  ]);

  return {
    "--background": "0 0% 100%",
    "--foreground": hslChannels(foreground.h, foreground.s, foreground.l),
    "--card": "0 0% 100%",
    "--card-foreground": hslChannels(foreground.h, foreground.s, foreground.l),
    "--popover": "0 0% 100%",
    "--popover-foreground": hslChannels(foreground.h, foreground.s, foreground.l),
    "--primary": hslChannels(primarySolid.fill.h, primarySolid.fill.s, primarySolid.fill.l),
    "--primary-foreground": primarySolid.foreground,
    "--ring": hslChannels(primarySolid.fill.h, primarySolid.fill.s, primarySolid.fill.l),
    "--secondary": hslChannels(secondaryFill.h, secondaryFill.s, secondaryFill.l),
    "--secondary-foreground": secondaryForeground,
    "--muted": hslChannels(muted.h, muted.s, muted.l),
    "--muted-foreground": hslChannels(mutedFg.h, mutedFg.s, mutedFg.l),
    "--accent": hslChannels(accentMuted.h, accentMuted.s, accentMuted.l),
    "--accent-foreground": hslChannels(accentMutedFg.h, accentMutedFg.s, accentMutedFg.l),
    "--border": hslChannels(border.h, border.s, border.l),
    "--input": hslChannels(border.h, border.s, border.l),
    "--sidebar": hslChannels(sidebarSolid.fill.h, sidebarSolid.fill.s, sidebarSolid.fill.l),
    "--sidebar-foreground": accessibleForeground(sidebarSolid.fill),
    "--sidebar-accent": hslChannels(sidebarAccent.h, sidebarAccent.s, sidebarAccent.l),
    "--sidebar-border": hslChannels(sidebarBorder.h, sidebarBorder.s, sidebarBorder.l),
    "--sidebar-indicator": hslChannels(
      sidebarIndicator.h,
      sidebarIndicator.s,
      sidebarIndicator.l
    ),
    ...toneVars("success", successBase),
    ...toneVars("warning", warningBase),
    ...toneVars("info", infoBase),
    ...toneVars("highlight", highlightBase),
    ...toneVars("destructive", destructiveBase),
    ...brandingPaletteCssVars(branding.brand_colors),
    ...brandingFontCssVars(branding),
  };
}

export function brandingThemeStyle(
  branding: BrandingThemeColors & BrandingFonts
): Record<string, string> {
  return brandingThemeCssVars(branding);
}
