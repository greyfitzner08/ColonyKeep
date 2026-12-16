import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getAppProfile } from "@/lib/auth";
import { canManageTrapEquipment } from "@/lib/permissions";
import { isTrapSchoolTeamName } from "@/lib/cases/assign-case-team";
import { buildVolunteerOptions } from "@/lib/equipment/volunteers";
import { TrapEquipmentManager } from "@/components/equipment/trap-equipment-manager";
import { PageHeader } from "@/components/layout/page-header";
import type { TrapEquipmentItem, TrapTeam } from "@/lib/types";

export default async function EquipmentPage() {
  const profile = await getAppProfile();
  if (!canManageTrapEquipment(profile)) redirect("/");

  const supabase = await createClient();
  const service = await createServiceClient();

  const [{ data: items }, { data: teams }, { data: profiles }, { data: applications }] =
    await Promise.all([
      supabase
        .from("trap_equipment_items")
        .select("*")
        .order("equipment_type")
        .order("created_at", { ascending: false }),
      supabase.from("trap_teams").select("id, name").eq("is_active", true).order("name"),
      service
        .from("profiles")
        .select(
          "id, email, full_name, volunteer_roles, team_id, role, phone, preferred_contact_method, preferred_contact_methods"
        )
        .not("role", "is", null),
      service.from("volunteer_applications").select("email, phone"),
    ]);

  const phonesByEmail = new Map<string, string>();
  for (const entry of profiles ?? []) {
    if (entry.phone?.trim()) {
      phonesByEmail.set(entry.email.toLowerCase(), entry.phone.trim());
    }
  }
  for (const application of applications ?? []) {
    const email = application.email?.toLowerCase();
    const phone = application.phone?.trim();
    if (email && phone && !phonesByEmail.has(email)) {
      phonesByEmail.set(email, phone);
    }
  }

  const volunteers = buildVolunteerOptions(profiles ?? [], phonesByEmail);
  // Trap School is a case-routing team, not an equipment-holding team.
  const equipmentTeams = ((teams ?? []) as TrapTeam[]).filter(
    (team) => !isTrapSchoolTeamName(team.name)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trap Equipment"
        description="Shared inventory across all trap teams. Use Filters to narrow by team, type, or status. Scan to claim checks gear out to you."
      />
      <TrapEquipmentManager
        items={(items ?? []) as TrapEquipmentItem[]}
        teams={equipmentTeams}
        volunteers={volunteers}
        defaultTeamId={profile?.team_id ?? null}
        currentProfileId={profile?.id ?? ""}
        currentUserName={profile?.full_name?.trim() || profile?.email || "You"}
      />
    </div>
  );
}
