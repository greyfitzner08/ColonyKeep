import { createClient } from "@/lib/supabase/server";
import { getAppProfile } from "@/lib/auth";
import { VolunteerApplicationsSeenTracker } from "@/components/layout/volunteer-applications-seen-tracker";
import { VolunteersManager } from "@/components/volunteers/volunteers-manager";
import { fetchVolunteerRoleCatalogInputs } from "@/lib/volunteers/load-role-catalog";
import { rowsToDismissedPairKeySet } from "@/lib/admin/dismissed-duplicates";
import {
  groupVolunteerStaffNotesByApplication,
  normalizeVolunteerStaffNotes,
} from "@/lib/volunteers/staff-notes";
import type { VolunteerApplication, TrapTeam, VolunteerRoleRequest, Profile } from "@/lib/types";

interface VolunteersPageProps {
  searchParams: Promise<{ status?: string }>;
}

export default async function VolunteersPage({ searchParams }: VolunteersPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const profile = await getAppProfile();

  let query = supabase
    .from("volunteer_applications")
    .select("*")
    .order("created_at", { ascending: false });
  if (params.status) {
    query = query.eq("status", params.status);
  }

  const [
    { data: applications },
    { data: teams },
    { data: roleRequests },
    { data: profiles },
    { catalog },
    { data: dismissedPairs },
    { data: staffNoteRows },
  ] = await Promise.all([
    query,
    supabase.from("trap_teams").select("*").eq("is_active", true),
    supabase.from("volunteer_role_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("*"),
    fetchVolunteerRoleCatalogInputs(supabase),
    supabase.from("dismissed_duplicate_pairs").select("entity_type, left_id, right_id"),
    supabase
      .from("volunteer_application_staff_notes")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  const profilesByEmail = Object.fromEntries(
    (profiles ?? []).map((entry) => [entry.email.toLowerCase(), entry as Profile])
  );
  const staffNotesByApplicationId = groupVolunteerStaffNotesByApplication(
    normalizeVolunteerStaffNotes(staffNoteRows ?? [])
  );

  const dismissedApplicationPairKeys = Array.from(
    rowsToDismissedPairKeySet(
      (dismissedPairs ?? [])
        .filter((row) => row.entity_type === "application")
        .map((row) => ({ left_id: row.left_id, right_id: row.right_id }))
    )
  );
  const dismissedProfilePairKeys = Array.from(
    rowsToDismissedPairKeySet(
      (dismissedPairs ?? [])
        .filter((row) => row.entity_type === "profile")
        .map((row) => ({ left_id: row.left_id, right_id: row.right_id }))
    )
  );

  return (
    <div className="space-y-6">
      {profile?.id ? <VolunteerApplicationsSeenTracker profileId={profile.id} /> : null}
      <VolunteersManager
        applications={(applications ?? []) as VolunteerApplication[]}
        teams={(teams ?? []) as TrapTeam[]}
        profilesByEmail={profilesByEmail}
        roleRequests={(roleRequests ?? []) as VolunteerRoleRequest[]}
        roleDescriptions={catalog}
        staffNotesByApplicationId={staffNotesByApplicationId}
        currentUserId={profile?.id ?? ""}
        currentUserName={profile?.full_name ?? profile?.email ?? "Admin"}
        currentUserEmail={profile?.email ?? ""}
        dismissedApplicationPairKeys={dismissedApplicationPairKeys}
        dismissedProfilePairKeys={dismissedProfilePairKeys}
      />
    </div>
  );
}
