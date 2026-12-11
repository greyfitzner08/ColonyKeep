-- Optional custom brand font for platform typography.
ALTER TABLE platform_branding
  ADD COLUMN IF NOT EXISTS font_url TEXT;

COMMENT ON COLUMN platform_branding.font_url IS
  'Public URL of an uploaded brand font (woff2/woff/ttf/otf) applied site-wide.';
