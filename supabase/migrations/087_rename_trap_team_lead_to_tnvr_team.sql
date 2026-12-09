-- Rename platform role trap_team_lead → tnvr_team (UI already says "TNVR Team").
-- profiles.role is text; library/team feed audiences are text[].

UPDATE public.profiles
SET role = 'tnvr_team'
WHERE role = 'trap_team_lead';

UPDATE public.library_documents
SET view_roles = array_replace(view_roles, 'trap_team_lead', 'tnvr_team')
WHERE 'trap_team_lead' = ANY (view_roles);

UPDATE public.team_announcements
SET view_roles = array_replace(view_roles, 'trap_team_lead', 'tnvr_team')
WHERE view_roles IS NOT NULL
  AND 'trap_team_lead' = ANY (view_roles);

CREATE OR REPLACE FUNCTION public.is_case_worker()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT is_admin()
    OR get_user_role() = 'tnvr_team'
    OR (
      get_user_role() = 'volunteer'
      AND (
        'intake_representative' = ANY(profile_volunteer_roles())
        OR profile_volunteer_roles() && ARRAY['trapper', 'trap_loaner', 'transporter', 'recovery']::TEXT[]
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_appointments()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT is_admin()
    OR get_user_role() IN ('tnvr_team', 'clinic_coordination')
    OR (
      get_user_role() = 'volunteer'
      AND profile_volunteer_roles() && ARRAY['trapper', 'trap_loaner', 'transporter', 'recovery']::TEXT[]
    );
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_trap_equipment()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT is_admin()
    OR get_user_role() = 'tnvr_team'
    OR (
      get_user_role() = 'volunteer'
      AND profile_volunteer_roles() && ARRAY['trapper', 'trap_loaner', 'transporter', 'recovery']::TEXT[]
    );
$function$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT get_user_role() IN ('admin', 'tnvr_team', 'clinic_coordination');
$function$;
