import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePreferredContactSelection } from "@/lib/volunteers/preferred-contact";
import { sortTrapTeams } from "@/lib/trap-teams/sort-teams";
import type { PreferredContactMethod, UserRole, VolunteerRole } from "@/lib/types";

export interface DirectoryContactEntry {
  method: PreferredContactMethod;
  value: string;
  isPrimary: boolean;
}

export interface VolunteerDirectoryEntry {
  id: string;
  full_name: string | null;
  preferred_contact_method: PreferredContactMethod | null;
  contacts: DirectoryContactEntry[];
  volunteer_roles: VolunteerRole[];
  platform_role: UserRole;
  team_id: string | null;
  team_name: string | null;
  home_zip: string | null;
}

const PROFILE_FIELDS =
  "id, full_name, email, phone, preferred_contact_method, preferred_contact_methods, volunteer_roles, role, team_id, home_zip";

const PROFILE_FIELDS_LEGACY =
  "id, full_name, email, phone, preferred_contact_method, volunteer_roles, role, team_id, home_zip";

const PROFILE_FIELDS_FALLBACK =
  "id, full_name, email, phone, volunteer_roles, role, team_id, home_zip";

interface DirectoryProfileRow {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  preferred_contact_method?: string | null;
  preferred_contact_methods?: string[] | null;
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
    const legacyResult = await service
      .from("profiles")
      .select(PROFILE_FIELDS_LEGACY)
      .not("role", "is", null)
      .order("full_name");

    if (legacyResult.error && isMissingColumnError(legacyResult.error.message)) {
      const fallbackResult = await service
        .from("profiles")
        .select(PROFILE_FIELDS_FALLBACK)
        .not("role", "is", null)
        .order("full_name");
      profileRows = (fallbackResult.data ?? []) as DirectoryProfileRow[];
    } else {
      profileRows = (legacyResult.data ?? []) as DirectoryProfileRow[];
    }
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
      const { primary, methods } = resolvePreferredContactSelection(profile);
      const resolvedPhone = profile.phone?.trim() || applicationPhoneByEmail.get(emailKey) || null;
      const resolvedEmail = profile.email.trim() || null;
      const resolvedZip = profile.home_zip?.trim() || applicationZipByEmail.get(emailKey) || null;

      const contacts: DirectoryContactEntry[] = [];
      for (const method of methods) {
        const value = method === "email" ? resolvedEmail : resolvedPhone;
        if (!value) continue;
        contacts.push({
          method,
          value,
          isPrimary: method === primary,
        });
      }

      return {
        id: profile.id,
        full_name: profile.full_name,
        preferred_contact_method: primary,
        contacts,
        volunteer_roles: (profile.volunteer_roles ?? []) as VolunteerRole[],
        platform_role: profile.role as UserRole,
        team_id: profile.team_id,
        team_name: profile.team_id ? teamNameById.get(profile.team_id) ?? null : null,
        home_zip: resolvedZip,
      };
    })
    .sort((left, right) =>
      (left.full_name ?? left.contacts[0]?.value ?? "").localeCompare(
        right.full_name ?? right.contacts[0]?.value ?? "",
        undefined,
        { sensitivity: "base" }
      )
    );

  return {
    entries,
    teams: sortTrapTeams((teams ?? []).map((team) => ({ id: team.id, name: team.name }))),
  };
}
