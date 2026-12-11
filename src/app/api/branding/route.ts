import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SIDEBAR_COLOR,
  isValidHexColor,
  DEFAULT_INTAKE_ABOUT_MESSAGE,
  normalizeBrandColors,
  normalizeBrandFontUrl,
  normalizeFontLibrary,
  normalizeGoogleCalendarEmbedUrl,
  normalizeHexColor,
  normalizeOptionalHexColor,
  normalizePlatformBranding,
  normalizePublicHttpsUrl,
  type PlatformBranding,
} from "@/lib/branding";
import { normalizeIntakeHelpFunnelRules } from "@/lib/intake/help-funnel";
import { normalizeVolunteerSignupSteps } from "@/lib/volunteers/signup-steps";
import { createServiceClient } from "@/lib/supabase/server";
import { intakeAboutPlainText, sanitizeIntakeAboutHtml } from "@/lib/intake-about-html";

const MAX_NAME_LENGTH = 80;
const MAX_CALENDAR_EMBED_LENGTH = 2000;
const MAX_INTAKE_ABOUT_LENGTH = 12000;
const MAX_DONATE_TEXT_LENGTH = 80;

function validateName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_NAME_LENGTH) return null;
  return trimmed;
}

function validateLogoUrl(logoUrl: unknown): string | null | undefined {
  if (logoUrl === null) return null;
  if (logoUrl === undefined) return undefined;
  if (typeof logoUrl !== "string") return undefined;
  const trimmed = logoUrl.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

function validateThemeColor(value: unknown, fallback: string): string | null {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!isValidHexColor(withHash)) return null;
  return normalizeHexColor(withHash, fallback);
}

const BRANDING_SELECT =
  "app_name, logo_url, logo_light_url, font_url, font_heading_url, font_subheading_url, font_library, primary_color, sidebar_color, accent_color, secondary_color, brand_colors, google_calendar_embed_url, intake_about_message, intake_donate_url, intake_donate_text, intake_help_funnel_rules, volunteer_signup_steps, adoption_entrance_about_message, adoption_entrance_button_text, adoption_entrance_button_url, adoption_entrance_links" as const;

export async function GET() {
  try {
    const service = await createServiceClient();
    const { data, error } = await service
      .from("platform_branding")
      .select(BRANDING_SELECT)
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ branding: normalizePlatformBranding(data) satisfies PlatformBranding });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load branding" },
      { status: 500 }
    );
  }
}

async function saveIntakeIntro(
  body: {
    intake_about_message?: unknown;
    intake_donate_text?: unknown;
    intake_donate_url?: unknown;
    intake_help_funnel_rules?: unknown;
  },
  profileId: string
): Promise<NextResponse> {
  const aboutRaw = body.intake_about_message ?? null;
  const aboutMessage =
    typeof aboutRaw === "string" && intakeAboutPlainText(aboutRaw).trim()
      ? sanitizeIntakeAboutHtml(aboutRaw, { allowLinks: true })
      : DEFAULT_INTAKE_ABOUT_MESSAGE;
  if (aboutMessage.length > MAX_INTAKE_ABOUT_LENGTH) {
    return NextResponse.json({ error: "The inquiry form intro is too long." }, { status: 400 });
  }

  const donateTextRaw = body.intake_donate_text ?? "";
  const donateText =
    typeof donateTextRaw === "string" ? donateTextRaw.trim().slice(0, MAX_DONATE_TEXT_LENGTH) : "";
  const donateRaw = body.intake_donate_url ?? null;
  const donateUrl = normalizePublicHttpsUrl(
    typeof donateRaw === "string" || donateRaw === null ? donateRaw : undefined
  );
  const warning =
    donateUrl === undefined
      ? "The button link needs to be a web address. Your text was saved."
      : donateText && !donateUrl
        ? "Add a link for the button, or clear the button label. Your text was saved."
        : null;

  const helpFunnelRules = normalizeIntakeHelpFunnelRules(body.intake_help_funnel_rules);

  const service = await createServiceClient();
  const { data, error } = await service
    .from("platform_branding")
    .update({
      intake_about_message: aboutMessage,
      intake_help_funnel_rules: helpFunnelRules,
      ...(warning
        ? {}
        : {
            intake_donate_text: donateText,
            intake_donate_url: donateUrl,
          }),
      updated_by: profileId,
    })
    .eq("id", 1)
    .select(BRANDING_SELECT)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (!data) {
    return NextResponse.json({ error: "Branding settings were not found." }, { status: 404 });
  }
  return NextResponse.json({
    branding: normalizePlatformBranding(data),
    warning,
  });
}

export async function POST(request: NextRequest) {
  const { profile, response } = await requireApiRole(["admin"]);
  if (response) return response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if ("section" in body && body.section === "intake") {
    return saveIntakeIntro(body, profile!.id);
  }

  if ("section" in body && body.section === "volunteer-signup") {
    const steps = normalizeVolunteerSignupSteps(
      (body as { volunteer_signup_steps?: unknown }).volunteer_signup_steps
    );
    const service = await createServiceClient();
    const { data, error } = await service
      .from("platform_branding")
      .update({
        volunteer_signup_steps: steps,
        updated_by: profile!.id,
      })
      .eq("id", 1)
      .select(BRANDING_SELECT)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!data) {
      return NextResponse.json({ error: "Branding settings were not found." }, { status: 404 });
    }
    return NextResponse.json({ branding: normalizePlatformBranding(data) });
  }

  const appName = validateName((body as { app_name?: unknown }).app_name);
  if (!appName) {
    return NextResponse.json(
      { error: `Enter an app name (1–${MAX_NAME_LENGTH} characters).` },
      { status: 400 }
    );
  }

  const logoResult = validateLogoUrl((body as { logo_url?: unknown }).logo_url);
  if (logoResult === undefined && (body as { logo_url?: unknown }).logo_url !== undefined) {
    return NextResponse.json({ error: "Logo URL must be a valid http(s) link." }, { status: 400 });
  }

  const logoLightResult = validateLogoUrl((body as { logo_light_url?: unknown }).logo_light_url);
  if (
    logoLightResult === undefined &&
    (body as { logo_light_url?: unknown }).logo_light_url !== undefined
  ) {
    return NextResponse.json(
      { error: "Light-background logo URL must be a valid http(s) link." },
      { status: 400 }
    );
  }

  function parseFontField(
    raw: unknown,
    label: string
  ): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
    if (raw === undefined) return { ok: true, value: undefined };
    const parsed = normalizeBrandFontUrl(
      typeof raw === "string" || raw === null ? raw : undefined
    );
    if (parsed === undefined) {
      return {
        ok: false,
        error: `${label} must be a valid http(s) link to a WOFF2, WOFF, TTF, or OTF file.`,
      };
    }
    return { ok: true, value: parsed };
  }

  const fontBody = parseFontField((body as { font_url?: unknown }).font_url, "Body font URL");
  if (!fontBody.ok) {
    return NextResponse.json({ error: fontBody.error }, { status: 400 });
  }
  const fontHeading = parseFontField(
    (body as { font_heading_url?: unknown }).font_heading_url,
    "Heading font URL"
  );
  if (!fontHeading.ok) {
    return NextResponse.json({ error: fontHeading.error }, { status: 400 });
  }
  const fontSubheading = parseFontField(
    (body as { font_subheading_url?: unknown }).font_subheading_url,
    "Subheading font URL"
  );
  if (!fontSubheading.ok) {
    return NextResponse.json({ error: fontSubheading.error }, { status: 400 });
  }

  const fontLibraryRaw = (body as { font_library?: unknown }).font_library;
  const fontLibrary =
    fontLibraryRaw === undefined
      ? undefined
      : normalizeFontLibrary(fontLibraryRaw, [
          fontBody.value ?? null,
          fontHeading.value ?? null,
          fontSubheading.value ?? null,
        ]);

  const primaryColor = validateThemeColor(
    (body as { primary_color?: unknown }).primary_color,
    DEFAULT_PRIMARY_COLOR
  );
  if (!primaryColor) {
    return NextResponse.json(
      { error: "Primary color must be a hex value like #21966B." },
      { status: 400 }
    );
  }

  const sidebarColor = validateThemeColor(
    (body as { sidebar_color?: unknown }).sidebar_color,
    DEFAULT_SIDEBAR_COLOR
  );
  if (!sidebarColor) {
    return NextResponse.json(
      { error: "Sidebar color must be a hex value like #142E26." },
      { status: 400 }
    );
  }

  const accentRaw = (body as { accent_color?: unknown }).accent_color;
  const accentColor =
    accentRaw === undefined
      ? undefined
      : normalizeOptionalHexColor(
          typeof accentRaw === "string" || accentRaw === null ? accentRaw : undefined
        );
  if (
    accentRaw !== undefined &&
    accentRaw !== null &&
    typeof accentRaw === "string" &&
    accentRaw.trim() &&
    accentColor === null
  ) {
    return NextResponse.json(
      { error: "Accent color must be a hex value like #21966B." },
      { status: 400 }
    );
  }

  const secondaryRaw = (body as { secondary_color?: unknown }).secondary_color;
  const secondaryColor =
    secondaryRaw === undefined
      ? undefined
      : normalizeOptionalHexColor(
          typeof secondaryRaw === "string" || secondaryRaw === null ? secondaryRaw : undefined
        );
  if (
    secondaryRaw !== undefined &&
    secondaryRaw !== null &&
    typeof secondaryRaw === "string" &&
    secondaryRaw.trim() &&
    secondaryColor === null
  ) {
    return NextResponse.json(
      { error: "Secondary color must be a hex value like #21966B." },
      { status: 400 }
    );
  }

  const brandColorsRaw = (body as { brand_colors?: unknown }).brand_colors;
  const brandColors =
    brandColorsRaw === undefined ? undefined : normalizeBrandColors(brandColorsRaw);

  const calendarRaw = (body as { google_calendar_embed_url?: unknown }).google_calendar_embed_url;
  if (typeof calendarRaw === "string" && calendarRaw.length > MAX_CALENDAR_EMBED_LENGTH) {
    return NextResponse.json(
      { error: "Google Calendar embed URL is too long." },
      { status: 400 }
    );
  }
  const calendarEmbed =
    calendarRaw === undefined
      ? null
      : normalizeGoogleCalendarEmbedUrl(
          typeof calendarRaw === "string" || calendarRaw === null ? calendarRaw : undefined
        );
  if (calendarEmbed === undefined) {
    return NextResponse.json(
      {
        error:
          "Paste a Google Calendar embed URL (calendar.google.com/calendar/embed?…) or the full iframe HTML.",
      },
      { status: 400 }
    );
  }

  const service = await createServiceClient();
  const payload = {
    id: 1,
    app_name: appName,
    logo_url: logoResult === undefined ? null : logoResult,
    logo_light_url: logoLightResult === undefined ? null : logoLightResult,
    ...(fontBody.value !== undefined ? { font_url: fontBody.value } : {}),
    ...(fontHeading.value !== undefined ? { font_heading_url: fontHeading.value } : {}),
    ...(fontSubheading.value !== undefined
      ? { font_subheading_url: fontSubheading.value }
      : {}),
    ...(fontLibrary !== undefined ? { font_library: fontLibrary } : {}),
    primary_color: primaryColor,
    sidebar_color: sidebarColor,
    ...(accentRaw !== undefined ? { accent_color: accentColor } : {}),
    ...(secondaryRaw !== undefined ? { secondary_color: secondaryColor } : {}),
    ...(brandColors !== undefined ? { brand_colors: brandColors } : {}),
    google_calendar_embed_url: calendarEmbed,
    updated_by: profile!.id,
  };

  const { data, error } = await service
    .from("platform_branding")
    .upsert(payload, { onConflict: "id" })
    .select(BRANDING_SELECT)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ branding: normalizePlatformBranding(data) });
}
