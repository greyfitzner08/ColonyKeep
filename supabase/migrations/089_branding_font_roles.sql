-- Separate brand fonts for body, headings, and subheadings.
-- font_url remains the body/text font for backward compatibility.

ALTER TABLE platform_branding
  ADD COLUMN IF NOT EXISTS font_heading_url TEXT,
  ADD COLUMN IF NOT EXISTS font_subheading_url TEXT;

COMMENT ON COLUMN platform_branding.font_url IS
  'Public URL of the body/text brand font (woff2/woff/ttf/otf).';
COMMENT ON COLUMN platform_branding.font_heading_url IS
  'Public URL of the headline brand font used for page titles and h1.';
COMMENT ON COLUMN platform_branding.font_subheading_url IS
  'Public URL of the subheading brand font used for section titles (h2/h3).';
