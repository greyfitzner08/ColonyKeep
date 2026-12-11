-- Extra theme colors + reusable named brand color palette.
ALTER TABLE platform_branding
  ADD COLUMN IF NOT EXISTS accent_color TEXT,
  ADD COLUMN IF NOT EXISTS secondary_color TEXT,
  ADD COLUMN IF NOT EXISTS brand_colors JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN platform_branding.accent_color IS
  'Optional accent theme color. Null derives accent from primary.';
COMMENT ON COLUMN platform_branding.secondary_color IS
  'Optional secondary theme color. Null derives secondary from primary.';
COMMENT ON COLUMN platform_branding.brand_colors IS
  'Named brand colors [{id,name,color}] exposed as --brand-* CSS variables.';
