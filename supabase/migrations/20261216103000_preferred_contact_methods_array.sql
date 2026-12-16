-- Allow users to select multiple preferred contact methods while keeping
-- preferred_contact_method as their required primary method.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_contact_methods text[]
  CHECK (
    preferred_contact_methods IS NULL
    OR preferred_contact_methods <@ ARRAY['email', 'text', 'phone']::text[]
  );

ALTER TABLE public.volunteer_applications
  ADD COLUMN IF NOT EXISTS preferred_contact_methods text[]
  CHECK (
    preferred_contact_methods IS NULL
    OR preferred_contact_methods <@ ARRAY['email', 'text', 'phone']::text[]
  );

UPDATE public.profiles
SET preferred_contact_methods = ARRAY[preferred_contact_method]
WHERE preferred_contact_method IS NOT NULL
  AND (preferred_contact_methods IS NULL OR cardinality(preferred_contact_methods) = 0);

UPDATE public.volunteer_applications
SET preferred_contact_methods = ARRAY[preferred_contact_method]
WHERE preferred_contact_method IS NOT NULL
  AND (preferred_contact_methods IS NULL OR cardinality(preferred_contact_methods) = 0);
