"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ImagePlus, Plus, RotateCcw, Trash2, Type } from "lucide-react";
import { BrandMark } from "@/components/branding/brand-mark";
import { brandingStyleProps } from "@/components/branding/branding-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SIDEBAR_COLOR,
  brandFontDisplayName,
  brandFontExtension,
  brandingFontFaceCss,
  brandingStoragePathFromUrl,
  createBrandColorSwatch,
  createBrandFontAsset,
  isAllowedBrandFontFile,
  isValidHexColor,
  normalizeBrandColors,
  normalizeFontLibrary,
  normalizeHexColor,
  normalizeOptionalHexColor,
  removeFontLibraryAsset,
  upsertFontLibraryAsset,
  type BrandColorSwatch,
  type BrandFontAsset,
  type BrandFontRole,
  type PlatformBranding,
} from "@/lib/branding";
import { createClient } from "@/lib/supabase/client";

interface BrandingSettingsProps {
  branding: PlatformBranding;
}

type BrandingPayload = {
  app_name: string;
  logo_url: string | null;
  logo_light_url: string | null;
  font_url: string | null;
  font_heading_url: string | null;
  font_subheading_url: string | null;
  font_library: BrandFontAsset[];
  primary_color: string;
  sidebar_color: string;
  accent_color: string | null;
  secondary_color: string | null;
  brand_colors: BrandColorSwatch[];
  google_calendar_embed_url: string | null;
};

type LogoSlot = "dark" | "light";
type UploadSlot = LogoSlot | "font-library";

const FONT_ROLE_FIELDS: Record<
  BrandFontRole,
  {
    label: string;
    description: string;
    payloadKey: "font_url" | "font_heading_url" | "font_subheading_url";
    previewClassName: string;
    sample: string;
  }
> = {
  body: {
    label: "Body text",
    description: "Paragraphs, forms, buttons, and most UI copy.",
    payloadKey: "font_url",
    previewClassName: "font-sans text-sm",
    sample: "Body text looks like this across the app.",
  },
  heading: {
    label: "Headlines",
    description: "Page titles and main headlines (h1).",
    payloadKey: "font_heading_url",
    previewClassName: "font-heading text-2xl font-bold tracking-tight",
    sample: "Headline sample",
  },
  subheading: {
    label: "Subheadings",
    description: "Section titles and card headings (h2/h3).",
    payloadKey: "font_subheading_url",
    previewClassName: "font-subheading text-lg font-semibold",
    sample: "Subheading sample",
  },
};

function CollapsibleCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader className="p-0">
        <button
          type="button"
          className="flex w-full items-start justify-between gap-3 px-6 py-4 text-left"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <span>
            <CardTitle className="text-base">{title}</CardTitle>
            {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
          </span>
          <ChevronDown className={`mt-1 h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </CardHeader>
      {open ? <CardContent className="space-y-4 border-t pt-4">{children}</CardContent> : null}
    </Card>
  );
}

function ColorField({
  id,
  label,
  description,
  value,
  onChange,
  onClear,
  clearLabel = "Use auto",
}: {
  id: string;
  label: string;
  description: string;
  value: string;
  onChange: (next: string) => void;
  onClear?: () => void;
  clearLabel?: string;
}) {
  const hexValue = isValidHexColor(value) ? normalizeHexColor(value, value) : value;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {onClear ? (
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={onClear}>
            {clearLabel}
          </Button>
        ) : null}
      </div>
      <div className="flex items-center gap-3">
        <input
          id={`${id}-swatch`}
          type="color"
          value={isValidHexColor(hexValue) ? hexValue : "#000000"}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="h-10 w-12 cursor-pointer rounded border bg-transparent p-1"
          aria-label={`${label} color picker`}
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="#21966B"
          className="font-mono uppercase"
          maxLength={7}
        />
      </div>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

export function BrandingSettings({ branding }: BrandingSettingsProps) {
  const router = useRouter();
  const darkLogoInputRef = useRef<HTMLInputElement>(null);
  const lightLogoInputRef = useRef<HTMLInputElement>(null);
  const libraryFontInputRef = useRef<HTMLInputElement>(null);
  const [appName, setAppName] = useState(branding.app_name);
  const [logoUrl, setLogoUrl] = useState<string | null>(branding.logo_url);
  const [logoLightUrl, setLogoLightUrl] = useState<string | null>(branding.logo_light_url);
  const [fontUrl, setFontUrl] = useState<string | null>(branding.font_url);
  const [fontHeadingUrl, setFontHeadingUrl] = useState<string | null>(branding.font_heading_url);
  const [fontSubheadingUrl, setFontSubheadingUrl] = useState<string | null>(
    branding.font_subheading_url
  );
  const [fontLibrary, setFontLibrary] = useState<BrandFontAsset[]>(branding.font_library);
  const [manageFontId, setManageFontId] = useState<string>("");
  const [renameFontName, setRenameFontName] = useState("");
  const [primaryColor, setPrimaryColor] = useState(branding.primary_color);
  const [sidebarColor, setSidebarColor] = useState(branding.sidebar_color);
  const [accentColor, setAccentColor] = useState(branding.accent_color ?? "");
  const [secondaryColor, setSecondaryColor] = useState(branding.secondary_color ?? "");
  const [brandColors, setBrandColors] = useState<BrandColorSwatch[]>(branding.brand_colors);
  const [calendarEmbedUrl, setCalendarEmbedUrl] = useState(
    branding.google_calendar_embed_url ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<UploadSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/branding/fonts");
        const payload = await response.json().catch(() => null);
        if (cancelled || !response.ok || !Array.isArray(payload?.fonts)) return;
        setFontLibrary(
          normalizeFontLibrary(payload.fonts, [fontUrl, fontHeadingUrl, fontSubheadingUrl])
        );
      } catch {
        // Keep seeded library from branding props.
      }
    })();
    return () => {
      cancelled = true;
    };
    // Load once on mount so previously uploaded storage fonts stay available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draftPrimary = isValidHexColor(primaryColor)
    ? normalizeHexColor(primaryColor, DEFAULT_PRIMARY_COLOR)
    : branding.primary_color;
  const draftSidebar = isValidHexColor(sidebarColor)
    ? normalizeHexColor(sidebarColor, DEFAULT_SIDEBAR_COLOR)
    : branding.sidebar_color;
  const fontDraft = {
    font_url: fontUrl,
    font_heading_url: fontHeadingUrl,
    font_subheading_url: fontSubheadingUrl,
  };
  const draftAccent = normalizeOptionalHexColor(accentColor);
  const draftSecondary = normalizeOptionalHexColor(secondaryColor);
  const draftBrandColors = normalizeBrandColors(brandColors);
  const sortedFontLibrary = useMemo(
    () =>
      [...fontLibrary].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      ),
    [fontLibrary]
  );
  const managedFont = sortedFontLibrary.find((asset) => asset.id === manageFontId) ?? null;
  const previewStyle = brandingStyleProps({
    primary_color: draftPrimary,
    sidebar_color: draftSidebar,
    accent_color: draftAccent,
    secondary_color: draftSecondary,
    brand_colors: draftBrandColors,
    ...fontDraft,
  });
  const previewFontFace = brandingFontFaceCss(fontDraft);

  function fontUrlForRole(role: BrandFontRole): string | null {
    if (role === "heading") return fontHeadingUrl;
    if (role === "subheading") return fontSubheadingUrl;
    return fontUrl;
  }

  function setFontUrlForRole(role: BrandFontRole, next: string | null) {
    if (role === "heading") setFontHeadingUrl(next);
    else if (role === "subheading") setFontSubheadingUrl(next);
    else setFontUrl(next);
  }

  function selectFontForManage(asset: BrandFontAsset | null) {
    setManageFontId(asset?.id ?? "");
    setRenameFontName(asset?.name ?? "");
  }

  async function saveBranding(next: BrandingPayload) {
    setSaving(true);
    setError(null);
    setSavedMessage(null);
    const response = await fetch("/api/branding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const result = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(result?.error ?? "Unable to save branding");
      return false;
    }

    const saved = result?.branding as PlatformBranding | undefined;
    if (saved) {
      setAppName(saved.app_name);
      setLogoUrl(saved.logo_url);
      setLogoLightUrl(saved.logo_light_url);
      setFontUrl(saved.font_url);
      setFontHeadingUrl(saved.font_heading_url);
      setFontSubheadingUrl(saved.font_subheading_url);
      setFontLibrary(saved.font_library);
      if (manageFontId) {
        const stillThere = saved.font_library.find((asset) => asset.id === manageFontId);
        if (stillThere) setRenameFontName(stillThere.name);
        else selectFontForManage(null);
      }
      setPrimaryColor(saved.primary_color);
      setSidebarColor(saved.sidebar_color);
      setAccentColor(saved.accent_color ?? "");
      setSecondaryColor(saved.secondary_color ?? "");
      setBrandColors(saved.brand_colors);
      setCalendarEmbedUrl(saved.google_calendar_embed_url ?? "");
    }
    setSavedMessage("Branding saved. Theme colors and fonts apply across the app after refresh.");
    router.refresh();
    return true;
  }

  function currentPayload(overrides: Partial<BrandingPayload> = {}): BrandingPayload | null {
    if (!appName.trim()) return null;
    if (!isValidHexColor(primaryColor) || !isValidHexColor(sidebarColor)) return null;
    if (accentColor.trim() && !isValidHexColor(accentColor)) return null;
    if (secondaryColor.trim() && !isValidHexColor(secondaryColor)) return null;
    return {
      app_name: appName.trim(),
      logo_url: logoUrl,
      logo_light_url: logoLightUrl,
      font_url: fontUrl,
      font_heading_url: fontHeadingUrl,
      font_subheading_url: fontSubheadingUrl,
      font_library: normalizeFontLibrary(fontLibrary, [
        fontUrl,
        fontHeadingUrl,
        fontSubheadingUrl,
      ]),
      primary_color: normalizeHexColor(primaryColor, DEFAULT_PRIMARY_COLOR),
      sidebar_color: normalizeHexColor(sidebarColor, DEFAULT_SIDEBAR_COLOR),
      accent_color: normalizeOptionalHexColor(accentColor),
      secondary_color: normalizeOptionalHexColor(secondaryColor),
      brand_colors: normalizeBrandColors(brandColors),
      google_calendar_embed_url: calendarEmbedUrl.trim() || null,
      ...overrides,
    };
  }

  async function handleSave() {
    if (!isValidHexColor(primaryColor) || !isValidHexColor(sidebarColor)) {
      setError("Primary and sidebar colors must be hex values like #21966B.");
      return;
    }
    if (accentColor.trim() && !isValidHexColor(accentColor)) {
      setError("Accent color must be a hex value like #21966B.");
      return;
    }
    if (secondaryColor.trim() && !isValidHexColor(secondaryColor)) {
      setError("Secondary color must be a hex value like #21966B.");
      return;
    }
    const payload = currentPayload();
    if (!payload) {
      setError("Enter an app name and valid theme colors.");
      return;
    }
    await saveBranding(payload);
  }

  async function handleLogoUpload(slot: LogoSlot, file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file (PNG, JPG, SVG, or WebP).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Logo must be 2 MB or smaller.");
      return;
    }

    setUploadingSlot(slot);
    setError(null);
    setSavedMessage(null);

    try {
      const supabase = createClient();
      const extension = file.name.split(".").pop()?.toLowerCase() || "png";
      const path = `logo-${slot}-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("branding").upload(path, file, {
        upsert: true,
        contentType: file.type,
      });
      if (uploadError) throw new Error(uploadError.message);

      const { data } = supabase.storage.from("branding").getPublicUrl(path);
      const nextLogoUrl = data.publicUrl;
      if (slot === "dark") setLogoUrl(nextLogoUrl);
      else setLogoLightUrl(nextLogoUrl);

      const payload = currentPayload({
        app_name: appName.trim() || branding.app_name,
        ...(slot === "dark" ? { logo_url: nextLogoUrl } : { logo_light_url: nextLogoUrl }),
      });
      if (!payload) {
        setError("Logo uploaded, but theme colors are invalid. Fix colors and save.");
        return;
      }
      const ok = await saveBranding(payload);
      if (!ok) {
        setError("Logo uploaded, but saving failed. Try Save again.");
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload logo");
    } finally {
      setUploadingSlot(null);
      if (slot === "dark" && darkLogoInputRef.current) darkLogoInputRef.current.value = "";
      if (slot === "light" && lightLogoInputRef.current) lightLogoInputRef.current.value = "";
    }
  }

  async function handleRemoveLogo(slot: LogoSlot) {
    if (slot === "dark") setLogoUrl(null);
    else setLogoLightUrl(null);
    const payload = currentPayload(
      slot === "dark" ? { logo_url: null } : { logo_light_url: null }
    );
    if (!payload) {
      setError("Fix theme colors before saving.");
      return;
    }
    await saveBranding(payload);
  }

  async function handleLibraryFontUpload(file: File) {
    const validationError = isAllowedBrandFontFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploadingSlot("font-library");
    setError(null);
    setSavedMessage(null);

    try {
      const supabase = createClient();
      const extension = brandFontExtension(file.name) || "woff2";
      const path = `font-library-${Date.now()}.${extension}`;
      const contentType =
        file.type ||
        (extension === "woff2"
          ? "font/woff2"
          : extension === "woff"
            ? "font/woff"
            : extension === "otf"
              ? "font/otf"
              : "font/ttf");
      const { error: uploadError } = await supabase.storage.from("branding").upload(path, file, {
        upsert: true,
        contentType,
      });
      if (uploadError) throw new Error(uploadError.message);

      const { data } = supabase.storage.from("branding").getPublicUrl(path);
      const asset = createBrandFontAsset({
        name: brandFontDisplayName(file.name),
        url: data.publicUrl,
      });
      if (!asset) {
        setError("Font uploaded, but it could not be saved to the library.");
        return;
      }

      const nextLibrary = upsertFontLibraryAsset(fontLibrary, asset);
      setFontLibrary(nextLibrary);
      selectFontForManage(asset);

      const payload = currentPayload({
        app_name: appName.trim() || branding.app_name,
        font_library: nextLibrary,
      });
      if (!payload) {
        setError("Font uploaded, but theme colors are invalid. Fix colors and save.");
        return;
      }
      const ok = await saveBranding(payload);
      if (!ok) {
        setError("Font uploaded, but saving failed. Try Save again.");
      } else {
        setSavedMessage(
          `Saved "${asset.name}" to your font library. Rename it below or assign it from a role dropdown.`
        );
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload font");
    } finally {
      setUploadingSlot(null);
      if (libraryFontInputRef.current) libraryFontInputRef.current.value = "";
    }
  }

  async function handleAssignFont(role: BrandFontRole, nextUrl: string | null) {
    setFontUrlForRole(role, nextUrl);
    const payload = currentPayload({ [FONT_ROLE_FIELDS[role].payloadKey]: nextUrl });
    if (!payload) {
      setError("Fix theme colors before saving.");
      return;
    }
    await saveBranding(payload);
  }

  async function handleRenameLibraryFont() {
    if (!managedFont) {
      setError("Choose a font to rename.");
      return;
    }
    const nextName = renameFontName.trim();
    if (!nextName) {
      setError("Enter a font name.");
      return;
    }
    const nextLibrary = upsertFontLibraryAsset(fontLibrary, {
      ...managedFont,
      name: nextName.slice(0, 80),
    });
    setFontLibrary(nextLibrary);
    setRenameFontName(nextName.slice(0, 80));
    const payload = currentPayload({ font_library: nextLibrary });
    if (!payload) {
      setError("Fix theme colors before saving.");
      return;
    }
    const ok = await saveBranding(payload);
    if (ok) setSavedMessage(`Renamed font to "${nextName.trim()}".`);
  }

  async function handleDeleteLibraryFont(asset: BrandFontAsset) {
    const nextLibrary = removeFontLibraryAsset(fontLibrary, asset.id);
    const nextBody = fontUrl === asset.url ? null : fontUrl;
    const nextHeading = fontHeadingUrl === asset.url ? null : fontHeadingUrl;
    const nextSubheading = fontSubheadingUrl === asset.url ? null : fontSubheadingUrl;
    setFontLibrary(nextLibrary);
    setFontUrl(nextBody);
    setFontHeadingUrl(nextHeading);
    setFontSubheadingUrl(nextSubheading);
    if (manageFontId === asset.id) selectFontForManage(null);

    const storagePath = brandingStoragePathFromUrl(asset.url);
    if (storagePath) {
      try {
        const supabase = createClient();
        await supabase.storage.from("branding").remove([storagePath]);
      } catch {
        // Library removal still succeeds even if storage cleanup fails.
      }
    }

    const payload = currentPayload({
      font_library: nextLibrary,
      font_url: nextBody,
      font_heading_url: nextHeading,
      font_subheading_url: nextSubheading,
    });
    if (!payload) {
      setError("Fix theme colors before saving.");
      return;
    }
    await saveBranding(payload);
  }

  function resetThemeColors() {
    setPrimaryColor(DEFAULT_PRIMARY_COLOR);
    setSidebarColor(DEFAULT_SIDEBAR_COLOR);
    setAccentColor("");
    setSecondaryColor("");
  }

  function addBrandColor() {
    if (brandColors.length >= 12) {
      setError("You can save up to 12 extra brand colors.");
      return;
    }
    const swatch = createBrandColorSwatch({
      name: `Color ${brandColors.length + 1}`,
      color: primaryColor && isValidHexColor(primaryColor) ? primaryColor : DEFAULT_PRIMARY_COLOR,
    });
    if (!swatch) return;
    setBrandColors((current) => [...current, swatch]);
  }

  function updateBrandColor(id: string, patch: Partial<Pick<BrandColorSwatch, "name" | "color">>) {
    setBrandColors((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))
    );
  }

  function removeBrandColor(id: string) {
    setBrandColors((current) => current.filter((entry) => entry.id !== id));
  }

  const busy = saving || uploadingSlot != null;

  return (
    <div className="max-w-3xl space-y-3">
      <CollapsibleCard
        title="App name and logos"
        description="The name and logos used on the sidebar, login, and public pages."
      >
          <div className="space-y-2">
            <Label htmlFor="branding-app-name">App name</Label>
            <Input
              id="branding-app-name"
              value={appName}
              onChange={(event) => setAppName(event.target.value)}
              maxLength={80}
              placeholder="TNVR Rescue"
            />
          </div>

          <div className="space-y-4 rounded-lg border p-4">
            <div>
              <p className="text-sm font-medium">Logos</p>
              <p className="text-xs text-muted-foreground">
                Use a light logo for the dark sidebar, and a dark logo for login and other light
                pages. Square PNG or SVG works best.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Logo on dark backgrounds</Label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={darkLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleLogoUpload("dark", file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => darkLogoInputRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  {uploadingSlot === "dark"
                    ? "Uploading…"
                    : logoUrl
                      ? "Replace dark logo"
                      : "Upload dark logo"}
                </Button>
                {logoUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleRemoveLogo("dark")}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">Shown in the sidebar (typically a light/white mark).</p>
            </div>

            <div className="space-y-2">
              <Label>Logo on light backgrounds</Label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={lightLogoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleLogoUpload("light", file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => lightLogoInputRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  {uploadingSlot === "light"
                    ? "Uploading…"
                    : logoLightUrl
                      ? "Replace light logo"
                      : "Upload light logo"}
                </Button>
                {logoLightUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void handleRemoveLogo("light")}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Shown on login and public pages (typically a dark/color mark). If missing, the dark
                logo is shown on a dark plate so it stays visible.
              </p>
            </div>
          </div>
      </CollapsibleCard>

      <CollapsibleCard
        title="Custom fonts"
        description="Upload fonts once, rename them, then pick from an A–Z dropdown for body, headlines, or subheadings."
      >
          <div className="space-y-4">
            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Font library</p>
                  <p className="text-xs text-muted-foreground">
                    Upload once, then choose fonts from the dropdowns below. WOFF2 preferred
                    (also WOFF, TTF, or OTF up to 5 MB).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={libraryFontInputRef}
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void handleLibraryFontUpload(file);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => libraryFontInputRef.current?.click()}
                  >
                    <Type className="h-4 w-4" />
                    {uploadingSlot === "font-library" ? "Uploading…" : "Upload font"}
                  </Button>
                </div>
              </div>

              {sortedFontLibrary.length === 0 ? (
                <p className="text-sm text-muted-foreground">No saved fonts yet.</p>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="branding-manage-font">Saved font</Label>
                    <Select
                      value={manageFontId || undefined}
                      onValueChange={(value) => {
                        const asset = sortedFontLibrary.find((entry) => entry.id === value) ?? null;
                        selectFontForManage(asset);
                      }}
                      disabled={busy}
                    >
                      <SelectTrigger id="branding-manage-font">
                        <SelectValue placeholder="Choose a font to rename or delete" />
                      </SelectTrigger>
                      <SelectContent>
                        {sortedFontLibrary.map((asset) => (
                          <SelectItem key={`manage-${asset.id}`} value={asset.id}>
                            {asset.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {managedFont ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1 space-y-2">
                        <Label htmlFor="branding-rename-font">Font name</Label>
                        <Input
                          id="branding-rename-font"
                          value={renameFontName}
                          onChange={(event) => setRenameFontName(event.target.value)}
                          maxLength={80}
                          placeholder="Font name"
                          disabled={busy}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={
                            busy ||
                            !renameFontName.trim() ||
                            renameFontName.trim() === managedFont.name
                          }
                          onClick={() => void handleRenameLibraryFont()}
                        >
                          Save name
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void handleDeleteLibraryFont(managedFont)}
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {(Object.keys(FONT_ROLE_FIELDS) as BrandFontRole[]).map((role) => {
              const meta = FONT_ROLE_FIELDS[role];
              const currentUrl = fontUrlForRole(role);
              return (
                <div key={role} className="space-y-2 rounded-lg border p-4">
                  <div>
                    <p className="text-sm font-medium">{meta.label}</p>
                    <p className="text-xs text-muted-foreground">{meta.description}</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`branding-font-${role}`}>Assigned font</Label>
                    <Select
                      value={currentUrl ?? "default"}
                      onValueChange={(value) => {
                        void handleAssignFont(role, value === "default" ? null : value);
                      }}
                      disabled={busy}
                    >
                      <SelectTrigger id={`branding-font-${role}`}>
                        <SelectValue placeholder="Default (Inter)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="default">Default (Inter)</SelectItem>
                        {sortedFontLibrary.map((asset) => (
                          <SelectItem key={`${role}-${asset.id}`} value={asset.url}>
                            {asset.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p
                    className={`rounded-md border bg-muted/40 px-3 py-2 ${meta.previewClassName}`}
                    style={previewStyle}
                  >
                    {meta.sample}
                  </p>
                </div>
              );
            })}
          </div>
      </CollapsibleCard>

      <CollapsibleCard
        title="Theme colors"
        description="Set core theme colors, then add extra named brand colors for your palette."
      >
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={resetThemeColors}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset defaults
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField
                id="branding-primary"
                label="Primary"
                description="Buttons, links, and focus rings"
                value={primaryColor}
                onChange={setPrimaryColor}
              />
              <ColorField
                id="branding-sidebar"
                label="Sidebar"
                description="Main navigation background"
                value={sidebarColor}
                onChange={setSidebarColor}
              />
              <ColorField
                id="branding-accent"
                label="Accent"
                description="Highlighted surfaces. Leave blank to auto-match primary."
                value={accentColor || draftPrimary}
                onChange={setAccentColor}
                onClear={() => setAccentColor("")}
              />
              <ColorField
                id="branding-secondary"
                label="Secondary"
                description="Secondary buttons and soft fills. Leave blank to auto-match primary."
                value={secondaryColor || "#F3F7F5"}
                onChange={setSecondaryColor}
                onClear={() => setSecondaryColor("")}
              />
            </div>

            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Extra brand colors</p>
                  <p className="text-xs text-muted-foreground">
                    Add named colors for your brand palette. They are available as CSS variables
                    like --brand-coral.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || brandColors.length >= 12}
                  onClick={addBrandColor}
                >
                  <Plus className="h-4 w-4" />
                  Add color
                </Button>
              </div>
              {brandColors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No extra brand colors yet.</p>
              ) : (
                <ul className="space-y-3">
                  {brandColors.map((swatch) => (
                    <li
                      key={swatch.id}
                      className="grid gap-3 rounded-md border bg-muted/30 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                    >
                      <Input
                        value={swatch.name}
                        onChange={(event) =>
                          updateBrandColor(swatch.id, { name: event.target.value })
                        }
                        placeholder="Color name"
                        maxLength={40}
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={
                            isValidHexColor(swatch.color)
                              ? normalizeHexColor(swatch.color, swatch.color)
                              : "#000000"
                          }
                          onChange={(event) =>
                            updateBrandColor(swatch.id, {
                              color: event.target.value.toUpperCase(),
                            })
                          }
                          className="h-10 w-12 cursor-pointer rounded border bg-transparent p-1"
                          aria-label={`${swatch.name || "Brand"} color picker`}
                        />
                        <Input
                          value={swatch.color}
                          onChange={(event) =>
                            updateBrandColor(swatch.id, { color: event.target.value })
                          }
                          className="w-28 font-mono uppercase"
                          maxLength={7}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => removeBrandColor(swatch.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {draftBrandColors.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {draftBrandColors.map((swatch) => (
                    <span
                      key={`preview-${swatch.id}`}
                      className="inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs"
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border"
                        style={{ backgroundColor: swatch.color }}
                        aria-hidden
                      />
                      {swatch.name}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
      </CollapsibleCard>

      <CollapsibleCard
        title="Public Google Calendar"
        description="Shown on Events. Paste the public embed URL from Google Calendar settings."
      >
            <Label htmlFor="branding-google-calendar">Embed URL</Label>
            <Input
              id="branding-google-calendar"
              value={calendarEmbedUrl}
              onChange={(event) => setCalendarEmbedUrl(event.target.value)}
              placeholder="https://calendar.google.com/calendar/embed?src=…"
              className="font-mono text-sm"
            />
            {calendarEmbedUrl.trim() && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => setCalendarEmbedUrl("")}
              >
                Clear calendar
              </Button>
            )}
      </CollapsibleCard>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {savedMessage && <p className="text-sm text-muted-foreground">{savedMessage}</p>}

          <Button
            type="button"
            disabled={
              busy ||
              !appName.trim() ||
              !isValidHexColor(primaryColor) ||
              !isValidHexColor(sidebarColor) ||
              Boolean(accentColor.trim() && !isValidHexColor(accentColor)) ||
              Boolean(secondaryColor.trim() && !isValidHexColor(secondaryColor))
            }
            onClick={() => void handleSave()}
          >
            {saving ? "Saving…" : "Save branding"}
          </Button>

      <CollapsibleCard
        title="Preview"
        description="Preview updates as you edit. Save to apply site-wide."
      >
          {previewFontFace ? (
            <style dangerouslySetInnerHTML={{ __html: previewFontFace }} />
          ) : null}
          <div
            className="rounded-lg border bg-sidebar p-4 text-sidebar-foreground"
            style={previewStyle}
          >
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-sidebar-foreground/60">
              Dark surface
            </p>
            <BrandMark
              surface="dark"
              appName={appName.trim() || branding.app_name}
              logoUrl={logoUrl}
              logoLightUrl={logoLightUrl}
              nameClassName="text-sidebar-foreground"
              subtitle="Colony Management"
              subtitleClassName="text-sidebar-foreground/60"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" type="button">
                Primary button
              </Button>
              <Button size="sm" type="button" variant="secondary">
                Secondary
              </Button>
              <Button size="sm" type="button" variant="outline" className="bg-accent text-accent-foreground">
                Accent
              </Button>
            </div>
            {draftBrandColors.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {draftBrandColors.map((swatch) => (
                  <span
                    key={`dark-swatch-${swatch.id}`}
                    className="inline-flex items-center gap-2 rounded-full border border-sidebar-border px-2.5 py-1 text-xs text-sidebar-foreground"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-sidebar-border"
                      style={{ backgroundColor: swatch.color }}
                      aria-hidden
                    />
                    {swatch.name}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="rounded-lg border bg-background p-4" style={previewStyle}>
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Light surface
            </p>
            <BrandMark
              surface="light"
              appName={appName.trim() || branding.app_name}
              logoUrl={logoUrl}
              logoLightUrl={logoLightUrl}
              nameClassName="text-primary"
            />
            <div className="mt-4 space-y-2 border-t pt-4">
              <p className="font-heading text-2xl font-bold tracking-tight">Headline sample</p>
              <p className="font-subheading text-lg font-semibold">Subheading sample</p>
              <p className="font-sans text-sm text-muted-foreground">
                Body text sample for forms, notes, and everyday UI copy.
              </p>
            </div>
          </div>
      </CollapsibleCard>
    </div>
  );
}
