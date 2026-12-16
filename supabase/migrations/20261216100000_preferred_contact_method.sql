-- Preferred contact method for Team Directory (replaces legacy directory/map privacy toggles).
-- Nullable initially so existing signed-in users are prompted once on next login to choose.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_contact_method text
  CHECK (preferred_contact_method IN ('email', 'text', 'phone'));

ALTER TABLE public.volunteer_applications
  ADD COLUMN IF NOT EXISTS preferred_contact_method text
  CHECK (preferred_contact_method IN ('email', 'text', 'phone'));
