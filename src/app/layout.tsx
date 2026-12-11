import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import { Inter } from "next/font/google";
import { BrandingProvider } from "@/components/branding/branding-provider";
import { brandingFontFaceCss, brandingThemeStyle } from "@/lib/branding";
import { getPlatformBranding } from "@/lib/branding-server";
import { APP_PUBLIC_URL } from "@/lib/org";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPlatformBranding();
  return {
    metadataBase: new URL(APP_PUBLIC_URL),
    title: `${branding.app_name} — Colony Management`,
    description:
      "Official ColonyKeep volunteer portal for Friends of Feral Felines, a Charlotte nonprofit helping community cats through TNVR.",
    alternates: { canonical: "/" },
    verification: {
      google: [
        "NjVMYcRagc1R4aOMHNAV_-aNyOg3WN1AVGKuHVnr3mo",
        "Ce7OT4gEfO-gpqGnW91LdeuyVqGkYuTR1BP6bt1mRs4",
      ],
    },
    icons: branding.logo_url
      ? {
          icon: [{ url: branding.logo_url }],
          apple: [{ url: branding.logo_url }],
        }
      : undefined,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const branding = await getPlatformBranding();
  const themeStyle = brandingThemeStyle(branding) as CSSProperties;
  const fontFace = brandingFontFaceCss(branding.font_url);

  return (
    <html lang="en" className={inter.variable} style={themeStyle}>
      <body className="font-sans antialiased">
        {fontFace ? <style dangerouslySetInnerHTML={{ __html: fontFace }} /> : null}
        <BrandingProvider branding={branding}>{children}</BrandingProvider>
      </body>
    </html>
  );
}
