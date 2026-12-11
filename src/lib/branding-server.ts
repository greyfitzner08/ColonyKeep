import { cache } from "react";
import {
  defaultPlatformBranding,
  normalizePlatformBranding,
  type PlatformBranding,
} from "@/lib/branding";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/** Cached per-request branding fetch for server components. */
export const getPlatformBranding = cache(async (): Promise<PlatformBranding> => {
  try {
    // Prefer service client so public pages still load branding if anon RLS misbehaves.
    let client;
    try {
      client = await createServiceClient();
    } catch {
      client = await createClient();
    }

    const { data, error } = await client
      .from("platform_branding")
      .select(
        "app_name, logo_url, logo_light_url, font_url, font_heading_url, font_subheading_url, font_library, primary_color, sidebar_color, accent_color, secondary_color, brand_colors, google_calendar_embed_url, intake_about_message, intake_donate_url, intake_donate_text, intake_help_funnel_rules, volunteer_signup_steps, adoption_entrance_about_message, adoption_entrance_button_text, adoption_entrance_button_url, adoption_entrance_links"
      )
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("[branding] Failed to load platform branding:", error.message);
      return defaultPlatformBranding();
    }

    return normalizePlatformBranding(data);
  } catch (error) {
    console.error("[branding] Unexpected branding load error:", error);
    return defaultPlatformBranding();
  }
});
