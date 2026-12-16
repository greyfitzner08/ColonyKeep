import { getCurrentUser, getSessionProfiles } from "@/lib/auth";
import { rolePreviewLabel } from "@/lib/admin/role-preview";
import { VolunteerGate } from "@/components/layout/volunteer-gate";
import { VolunteerApplicationGate } from "@/components/layout/volunteer-application-gate";
import { VolunteerRequirementsGate } from "@/components/layout/volunteer-requirements-gate";
import { SupabaseConfigGate } from "@/components/layout/supabase-config-gate";
import { AppShellFrame } from "@/components/layout/app-shell-frame";
import { isKnownUserRole } from "@/lib/constants";
import { hasSupabaseServerConfig } from "@/lib/supabase/env";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getPlatformBranding } from "@/lib/branding-server";
import { fetchVolunteerRoleCatalogInputs } from "@/lib/volunteers/load-role-catalog";
import {
  isApplicationPendingReview,
  requiresVolunteerApplication,
  requiresVolunteerRequirementCompletion,
} from "@/lib/volunteers/application-requirements";
import { loadVolunteerApplicationForEmail } from "@/lib/volunteers/load-application-for-profile";
import {
  fetchAdoptionApplicationsActivity,
  type AdoptionApplicationsActivity,
} from "@/lib/adoption/activity";
import {
  fetchIdleClaimFollowUpActivity,
  type IdleClaimFollowUpActivity,
} from "@/lib/cases/idle-claim-follow-up";
import { canAccessAdoptions, getProfilePermissions } from "@/lib/permissions";
import { fetchTeamFeedActivity, type TeamFeedActivity } from "@/lib/team-feed/activity";
import {
  fetchVolunteerApplicationsActivity,
  type VolunteerApplicationsActivity,
} from "@/lib/volunteers/activity";
import type { RoleDescription, VolunteerApplication } from "@/lib/types";

export async function AppShell({ children }: { children: React.ReactNode }) {
  if (!hasSupabaseServerConfig()) {
    return <SupabaseConfigGate />;
  }

  const user = await getCurrentUser();
  if (!user) {
    return <>{children}</>;
  }

  const { actualProfile: profile, effectiveProfile, previewKey } = await getSessionProfiles();
  const isActualAdmin = profile?.role === "admin";

  let roleDescriptions: RoleDescription[] = [];
  let signupRoleCatalog: RoleDescription[] = [];
  const supabase = await createClient();

  if (isActualAdmin) {
    const { catalog, signupCatalog } = await fetchVolunteerRoleCatalogInputs(supabase);
    roleDescriptions = catalog;
    signupRoleCatalog = signupCatalog;
  }

  const previewLabel = previewKey ? rolePreviewLabel(previewKey) : null;

  let application: VolunteerApplication | null = null;
  if (!isActualAdmin && profile?.email) {
    // Service role avoids RLS/email-case mismatches that can hide an approved
    // application and incorrectly show "Application Under Review".
    try {
      const service = await createServiceClient();
      application = await loadVolunteerApplicationForEmail(service, profile.email);
    } catch {
      const { data } = await supabase
        .from("volunteer_applications")
        .select("*")
        .ilike("email", profile.email.trim())
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      application = (data as VolunteerApplication | null) ?? null;
    }
  }

  if (!isActualAdmin && effectiveProfile && requiresVolunteerApplication(effectiveProfile, application)) {
    if (signupRoleCatalog.length === 0) {
      const { signupCatalog } = await fetchVolunteerRoleCatalogInputs(supabase);
      signupRoleCatalog = signupCatalog;
    }
    const branding = await getPlatformBranding();
    return (
      <VolunteerApplicationGate
        profile={effectiveProfile}
        signupRoleCatalog={signupRoleCatalog}
        signupSteps={branding.volunteer_signup_steps}
      />
    );
  }

  if (!isActualAdmin && effectiveProfile && isApplicationPendingReview(effectiveProfile, application)) {
    return <VolunteerGate application={application} />;
  }

  if (
    !isActualAdmin &&
    effectiveProfile &&
    application &&
    requiresVolunteerRequirementCompletion(effectiveProfile, application)
  ) {
    return <VolunteerRequirementsGate profile={effectiveProfile} application={application} />;
  }

  if (!isKnownUserRole(effectiveProfile?.role)) {
    return <VolunteerGate application={application} />;
  }

  const needsBirthday =
    !isActualAdmin &&
    effectiveProfile != null &&
    !effectiveProfile.birthday &&
    (!application || !application.birthday);

  const needsPreferredContact =
    !previewKey &&
    effectiveProfile != null &&
    !effectiveProfile.preferred_contact_method;

  const showPlatformTutorial =
    profile != null &&
    !profile.platform_tutorial_completed_at &&
    !needsBirthday &&
    !needsPreferredContact &&
    !previewKey;

  let preferredContactTeamName: string | null = null;
  let teamFeedActivity: TeamFeedActivity | null = null;
  let adoptionApplicationsActivity: AdoptionApplicationsActivity | null = null;
  let volunteerApplicationsActivity: VolunteerApplicationsActivity | null = null;
  let idleClaimFollowUpActivity: IdleClaimFollowUpActivity | null = null;
  if (effectiveProfile) {
    try {
      const supabase = await createClient();
      const service = await createServiceClient();
      if (needsPreferredContact && effectiveProfile.team_id) {
        const { data: teamRow } = await service
          .from("trap_teams")
          .select("name")
          .eq("id", effectiveProfile.team_id)
          .maybeSingle();
        preferredContactTeamName = teamRow?.name ?? null;
      }
      const permissions = getProfilePermissions(effectiveProfile);
      teamFeedActivity = await fetchTeamFeedActivity(supabase, service, effectiveProfile);
      if (canAccessAdoptions(effectiveProfile)) {
        adoptionApplicationsActivity = await fetchAdoptionApplicationsActivity(service);
      }
      if (permissions?.canManageVolunteers) {
        volunteerApplicationsActivity = await fetchVolunteerApplicationsActivity(service);
      }
      if (permissions?.canViewTrapQueue && effectiveProfile.email) {
        idleClaimFollowUpActivity = await fetchIdleClaimFollowUpActivity(
          supabase,
          effectiveProfile.email
        );
      }
    } catch {
      teamFeedActivity = null;
      adoptionApplicationsActivity = null;
      volunteerApplicationsActivity = null;
      idleClaimFollowUpActivity = null;
    }
  }

  return (
    <AppShellFrame
      effectiveProfile={effectiveProfile}
      previewKey={previewKey}
      previewLabel={previewLabel}
      isActualAdmin={isActualAdmin}
      roleDescriptions={roleDescriptions}
      needsBirthday={needsBirthday}
      needsPreferredContact={needsPreferredContact}
      preferredContactTeamName={preferredContactTeamName}
      showPlatformTutorial={showPlatformTutorial}
      teamFeedActivity={teamFeedActivity}
      adoptionApplicationsActivity={adoptionApplicationsActivity}
      volunteerApplicationsActivity={volunteerApplicationsActivity}
      idleClaimFollowUpActivity={idleClaimFollowUpActivity}
    >
      {children}
    </AppShellFrame>
  );
}
