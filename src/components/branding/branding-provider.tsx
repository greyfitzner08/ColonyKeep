"use client";

import { createContext, useContext, useEffect, type CSSProperties, type ReactNode } from "react";
import {
  DEFAULT_APP_NAME,
  brandingFontFaceCss,
  brandingThemeStyle,
  defaultPlatformBranding,
  type PlatformBranding,
} from "@/lib/branding";

const BrandingContext = createContext<PlatformBranding>(defaultPlatformBranding());

export function BrandingProvider({
  branding,
  children,
}: {
  branding: PlatformBranding;
  children: ReactNode;
}) {
  useEffect(() => {
    const vars = brandingThemeStyle(branding);
    const root = document.documentElement;
    for (const [key, value] of Object.entries(vars)) {
      root.style.setProperty(key, value);
    }

    const fontFace = brandingFontFaceCss(branding.font_url);
    let styleEl: HTMLStyleElement | null = null;
    if (fontFace) {
      styleEl = document.createElement("style");
      styleEl.setAttribute("data-brand-font", "true");
      styleEl.textContent = fontFace;
      document.head.appendChild(styleEl);
    }

    return () => {
      for (const key of Object.keys(vars)) {
        root.style.removeProperty(key);
      }
      styleEl?.remove();
    };
  }, [branding]);

  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>;
}

export function useBranding(): PlatformBranding {
  return useContext(BrandingContext);
}

export function useAppName(): string {
  return useBranding().app_name || DEFAULT_APP_NAME;
}

export function brandingStyleProps(
  branding: Pick<PlatformBranding, "primary_color" | "sidebar_color"> &
    Partial<Pick<PlatformBranding, "font_url">>
): CSSProperties {
  return brandingThemeStyle(branding) as CSSProperties;
}
