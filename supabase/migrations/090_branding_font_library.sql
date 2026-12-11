-- Persistent reusable brand font library (upload once, assign to any role).
ALTER TABLE platform_branding
  ADD COLUMN IF NOT EXISTS font_library JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN platform_branding.font_library IS
  'Saved brand fonts [{id,name,url,created_at}] that can be assigned to body/heading/subheading without re-uploading.';

-- Seed library entries from any fonts already assigned to roles.
UPDATE platform_branding
SET font_library = (
  SELECT COALESCE(jsonb_agg(asset ORDER BY asset ->> 'created_at'), '[]'::jsonb)
  FROM (
    SELECT DISTINCT ON (url)
      jsonb_build_object(
        'id', md5(url),
        'name', COALESCE(NULLIF(split_part(split_part(url, '/', -1), '?', 1), ''), 'Custom font'),
        'url', url,
        'created_at', COALESCE(updated_at, now())
      ) AS asset
    FROM (
      SELECT font_url AS url, updated_at FROM platform_branding WHERE font_url IS NOT NULL
      UNION ALL
      SELECT font_heading_url, updated_at FROM platform_branding WHERE font_heading_url IS NOT NULL
      UNION ALL
      SELECT font_subheading_url, updated_at FROM platform_branding WHERE font_subheading_url IS NOT NULL
    ) assigned
  ) seeded
)
WHERE id = 1
  AND COALESCE(jsonb_array_length(font_library), 0) = 0
  AND (
    font_url IS NOT NULL
    OR font_heading_url IS NOT NULL
    OR font_subheading_url IS NOT NULL
  );
