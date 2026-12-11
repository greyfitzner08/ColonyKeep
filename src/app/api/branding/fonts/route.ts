import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import {
  brandFontExtension,
  createBrandFontAsset,
  normalizeFontLibrary,
  normalizePlatformBranding,
  type BrandFontAsset,
} from "@/lib/branding";
import { createServiceClient } from "@/lib/supabase/server";

/** List saved + previously uploaded branding fonts for reuse. */
export async function GET() {
  const { response } = await requireApiRole(["admin"]);
  if (response) return response;

  try {
    const service = await createServiceClient();
    const { data: row, error } = await service
      .from("platform_branding")
      .select("font_url, font_heading_url, font_subheading_url, font_library")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const branding = normalizePlatformBranding(row);
    const fromStorage: BrandFontAsset[] = [];

    const { data: objects, error: listError } = await service.storage.from("branding").list("", {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });

    if (!listError && objects) {
      for (const object of objects) {
        if (!object.name || object.name.endsWith("/")) continue;
        if (!brandFontExtension(object.name)) continue;
        const { data } = service.storage.from("branding").getPublicUrl(object.name);
        const asset = createBrandFontAsset({
          name: object.name,
          url: data.publicUrl,
          created_at: object.created_at || undefined,
        });
        if (asset) fromStorage.push(asset);
      }
    }

    const fonts = normalizeFontLibrary(
      [...branding.font_library, ...fromStorage],
      [branding.font_url, branding.font_heading_url, branding.font_subheading_url]
    );

    const existingUrls = new Set(branding.font_library.map((font) => font.url));
    const discoveredNew = fonts.some((font) => !existingUrls.has(font.url));
    if (discoveredNew) {
      await service
        .from("platform_branding")
        .update({ font_library: fonts })
        .eq("id", 1);
    }

    return NextResponse.json({ fonts });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load fonts" },
      { status: 500 }
    );
  }
}
