import type { SupabaseClient } from "@supabase/supabase-js";
import { parsePreferredContactMethod } from "@/lib/volunteers/preferred-contact";
import { sortTrapTeams } from "@/lib/trap-teams/sort-teams";
import type { PreferredContactMethod, UserRole, VolunteerRole } from "@/lib/types";

export interface VolunteerDirectoryEntry {
  id: string;
  full_name: string | null;
  preferred_contact_method: PreferredContactMethod | null;
  contact_value: string | null;
  volunteer_roles: VolunteerRole[];
  platform_role: UserRole;
  team_id: string | null;
  team_name: string | null;
  home_zip: string | null;
}

const PROFILE_FIELDS =
  "id, full_name, email, phone, preferred_contact_method, volunteer_roles, role, team_id, home_zip";

const PROFILE_FIELDS_FALLBACK =
  "id, full_name, email, phone, volunteer_roles, role, team_id, home_zip";

interface DirectoryProfileRow {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  preferred_contact_method?: string | null;
  volunteer_roles: VolunteerRole[] | null;
  role: UserRole | null;
  team_id: string | null;
  home_zip: string | null;
}

function isMissingColumnError(message: string | undefined) {
  return Boolean(message?.includes("column") && message.includes("does not exist"));
}

export async function loadVolunteerDirectory(service: SupabaseClient): Promise<{
  entries: VolunteerDirectoryEntry[];
  teams: { id: string; name: string }[];
}> {
  const [{ data: profiles, error: profilesError }, { data: teams }, { data: applications }] =
    await Promise.all([
      service.from("profiles").select(PROFILE_FIELDS).not("role", "is", null).order("full_name"),
      service.from("trap_teams").select("id, name").eq("is_active", true),
      service
        .from("volunteer_applications")
        .select("email, phone, home_zip")
        .eq("status", "approved"),
    ]);

  let profileRows: DirectoryProfileRow[] = (profiles ?? []) as DirectoryProfileRow[];

  if (profilesError && isMissingColumnError(profilesError.message)) {
    const fallbackResult = await service
      .from("profiles")
      .select(PROFILE_FIELDS_FALLBACK)
      .not("role", "is", null)
      .order("full_name");
    profileRows = (fallbackResult.data ?? []) as DirectoryProfileRow[];
  }

  const teamNameById = new Map((teams ?? []).map((team) => [team.id, team.name]));
  const applicationPhoneByEmail = new Map<string, string>();
  const applicationZipByEmail = new Map<string, string>();

  for (const application of applications ?? []) {
    const email = application.email?.trim().toLowerCase();
    if (!email) continue;
    const phone = application.phone?.trim();
    if (phone && !applicationPhoneByEmail.has(email)) {
      applicationPhoneByEmail.set(email, phone);
    }
    const zip = application.home_zip?.trim();
    if (zip && !applicationZipByEmail.has(email)) {
      applicationZipByEmail.set(email, zip);
    }
  }

  const entries = profileRows
    .filter((profile) => profile.role)
    .map((profile): VolunteerDirectoryEntry => {
      const emailKey = profile.email.trim().toLowerCase();
      const method = parsePreferredContactMethod(profile.preferred_contact_method);
      const resolvedPhone = profile.phone?.trim() || applicationPhoneByEmail.get(emailKey) || null;
      const resolvedZip = profile.home_zip?.trim() || applicationZipByEmail.get(emailKey) || null;

      let contactValue: string | null = null;
      if (method === "email") {
        contactValue = profile.email.trim() || null;
      } else if (method === "text" || method === "phone") {
        contactValue = resolvedPhone;
      }

      return {
        id: profile.id,
        full_name: profile.full_name,
        preferred_contact_method: method,
        contact_value: contactValue,
        volunteer_roles: (profile.volunteer_roles ?? []) as VolunteerRole[],
        platform_role: profile.role as UserRole,
        team_id: profile.team_id,
        team_name: profile.team_id ? teamNameById.get(profile.team_id) ?? null : null,
        home_zip: resolvedZip,
      };
    })
    .sort((left, right) =>
      (left.full_name ?? left.contact_value ?? "").localeCompare(
        right.full_name ?? right.contact_value ?? "",
        undefined,
        { sensitivity: "base" }
      )
    );

  return {
    entries,
    teams: sortTrapTeams((teams ?? []).map((team) => ({ id: team.id, name: team.name }))),
  };
}
