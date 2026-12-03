-- Shared admin-only notes for volunteer onboarding review.
-- Kept off volunteer_applications so applicants cannot read staff commentary via SELECT own row.

CREATE TABLE IF NOT EXISTS public.volunteer_application_staff_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL
    REFERENCES public.volunteer_applications(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) > 0),
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_email text,
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS volunteer_application_staff_notes_application_created_idx
  ON public.volunteer_application_staff_notes (application_id, created_at DESC);

ALTER TABLE public.volunteer_application_staff_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage volunteer staff notes"
  ON public.volunteer_application_staff_notes;
CREATE POLICY "Admins manage volunteer staff notes"
  ON public.volunteer_application_staff_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

COMMENT ON TABLE public.volunteer_application_staff_notes IS
  'Append-only admin notes for volunteer application onboarding review.';

-- Backfill legacy single-field admin_notes into the first thread entry.
INSERT INTO public.volunteer_application_staff_notes (
  application_id,
  body,
  author_email,
  author_name,
  created_at
)
SELECT
  va.id,
  trim(va.admin_notes),
  NULLIF(trim(va.reviewed_by), ''),
  NULLIF(trim(va.reviewed_by), ''),
  coalesce(va.reviewed_at, va.updated_at, va.created_at, now())
FROM public.volunteer_applications va
WHERE va.admin_notes IS NOT NULL
  AND char_length(trim(va.admin_notes)) > 0
  AND NOT EXISTS (
    SELECT 1
    FROM public.volunteer_application_staff_notes n
    WHERE n.application_id = va.id
  );
