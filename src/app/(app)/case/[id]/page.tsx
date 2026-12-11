import { notFound } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getAppProfile } from "@/lib/auth";
import { CaseDetailTabs } from "@/components/cases/case-detail-tabs";
import { Badge } from "@/components/ui/badge";
import { STATUS_COLORS } from "@/lib/constants";
import { hasActiveMedicalFlag } from "@/lib/medical-flags";
import {
  getStatusLabel,
} from "@/lib/cases/statuses";
import {
  canIntakeReviewerWorkCase,
  intakeCaseRequiresClaim,
  intakeClaimGateMessage,
} from "@/lib/cases/intake-claim-gate";
import { ClaimantReviewFlag } from "@/components/cases/claimant-review-flag";
import { NeedsClinicDateFlag } from "@/components/cases/needs-clinic-date-flag";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { canAddCaseHistoryNote } from "@/lib/cases/case-permissions";
import { fetchCaseAssignees } from "@/lib/cases/case-assignees";
import { normalizeHistoryLog } from "@/lib/cases/history-log";
import {
  canViewRestrictedCaseContacts,
  redactHelpRequestContacts,
} from "@/lib/hotspots/contact-privacy";
import { isCaseWorker, isTrapQueueAssignedOnly, canManageAppointments } from "@/lib/permissions";
import { APPOINTMENTS_UI_ENABLED } from "@/lib/features";
import { CaseClaimActions } from "@/components/cases/case-claim-actions";
import { CaseNeedsMoreInfoAction } from "@/components/cases/case-needs-more-info-action";
import { PageHeader } from "@/components/layout/page-header";
import type { HelpRequest, Cat, Appointment, ClinicFix } from "@/lib/types";

interface CasePageProps {
  params: Promise<{ id: string }>;
}

export default async function CasePage({ params }: CasePageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const profile = await getAppProfile();

  const { data: helpRequest } = await supabase
    .from("help_requests")
    .select("*")
    .eq("id", id)
    .single();

  if (!helpRequest) notFound();

  const isAdmin = profile?.role === "admin";
  const assignedOnly = isTrapQueueAssignedOnly(profile);
  const [
    { data: cats },
    { data: appointments },
    { data: availableAppointments },
    { data: clinicFixes },
    { data: teams },
    assignees,
  ] = await Promise.all([
    supabase.from("cats").select("*").eq("help_request_id", id),
    APPOINTMENTS_UI_ENABLED
      ? supabase.from("appointments").select("*").eq("help_request_id", id)
      : Promise.resolve({ data: [] as Appointment[] }),
    APPOINTMENTS_UI_ENABLED
      ? supabase
          .from("appointments")
          .select("*")
          .eq("status", "available")
          .gte("date", new Date().toISOString().split("T")[0])
          .order("date")
      : Promise.resolve({ data: [] as Appointment[] }),
    supabase
      .from("clinic_fixes")
      .select("*")
      .eq("help_request_id", id)
      .order("fix_date", { ascending: false }),
    supabase.from("trap_teams").select("id, name, zip_codes").eq("is_active", true),
    isAdmin
      ? createServiceClient().then((service) =>
          fetchCaseAssignees(service, {
            preferredTeamId: (helpRequest as HelpRequest).assigned_team_id,
          })
        )
      : Promise.resolve([]),
  ]);

  const rawHr = {
    ...(helpRequest as HelpRequest),
    history_log: normalizeHistoryLog(helpRequest.history_log),
  };
  const actorEmail = profile?.email ?? "";
  const canViewContacts =
    !assignedOnly || canViewRestrictedCaseContacts(rawHr, actorEmail);
  const hr = canViewContacts ? rawHr : redactHelpRequestContacts(rawHr);
  const medical = hasActiveMedicalFlag(
    hr.medical_flags ?? [],
    hr.medical_flag_dismissed,
    hr.medical_flag_forced
  );

  const statusLabel = getStatusLabel(hr.status, "trap");
  const statusColor = STATUS_COLORS[hr.status];
  const requiresClaim = intakeCaseRequiresClaim(profile?.role, hr.status);
  const canWorkCase = canIntakeReviewerWorkCase({
    role: profile?.role,
    status: hr.status,
    claimedByEmail: rawHr.claimed_by_email,
    actorEmail,
  });
  const claimGate =
    requiresClaim && !canWorkCase
      ? assignedOnly && !rawHr.claimed_by_email?.trim()
        ? {
            kind: "unclaimed" as const,
            message:
              "This case is not assigned to you. An admin must assign it before you can work on it.",
          }
        : intakeClaimGateMessage({
            claimedByEmail: rawHr.claimed_by_email,
            claimedByName: rawHr.claimed_by_name,
            actorEmail,
          })
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{hr.case_number}</h1>
            <Badge className={cn("text-sm", statusColor)}>{statusLabel}</Badge>
            {medical && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" /> Medical
              </Badge>
            )}
            <NeedsClinicDateFlag helpRequest={hr} className="text-sm" />
            {hr.trap_school_eligible ? (
              <Badge variant="outline" className="text-sm">
                Trap School
              </Badge>
            ) : null}
            <ClaimantReviewFlag helpRequest={hr} />
          </>
        }
        description={
          <p className="max-w-3xl text-muted-foreground leading-relaxed">
            {canViewContacts ? hr.contact_name : "Contact hidden"}
            {hr.colony_zip ? ` · ${hr.colony_zip}` : ""}
            {hr.assigned_team_name ? ` · ${hr.assigned_team_name}` : ""}
          </p>
        }
        actions={
          <>
            <CaseClaimActions
              helpRequestId={hr.id}
              status={hr.status}
              claimedByEmail={rawHr.claimed_by_email}
              userEmail={actorEmail}
              userRole={profile?.role ?? null}
              isAdmin={isAdmin}
              canClaim={isCaseWorker(profile) && !assignedOnly}
              emphasizeClaim={Boolean(claimGate?.kind === "unclaimed") && !assignedOnly}
              caseNumber={hr.case_number}
              assignedTeamId={hr.assigned_team_id}
              assignees={assignees}
            />
            {canWorkCase && (
              <CaseNeedsMoreInfoAction
                helpRequestId={hr.id}
                status={hr.status}
                userRole={profile?.role ?? null}
              />
            )}
          </>
        }
      />

      {claimGate && (
        <div className="rounded-lg border border-warning-border bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground dark:border-warning dark:bg-warning/40 dark:text-warning-foreground">
          <p className="font-medium">
            {claimGate.kind === "unclaimed" ? "Claim required before editing" : "Case already claimed"}
          </p>
          <p className="mt-1">{claimGate.message}</p>
        </div>
      )}

      <CaseDetailTabs
        helpRequest={hr}
        cats={(cats ?? []) as Cat[]}
        appointments={(appointments ?? []) as Appointment[]}
        availableAppointments={(availableAppointments ?? []) as Appointment[]}
        clinicFixes={(clinicFixes ?? []) as ClinicFix[]}
        teams={teams ?? []}
        userRole={profile?.role ?? null}
        canReviewMedical={(profile?.role === "admin" || profile?.role === "tnvr_team") && canWorkCase}
        canAddHistoryNote={canAddCaseHistoryNote(profile) && canWorkCase}
        canLogClinicFix={canManageAppointments(profile) && canWorkCase}
        userName={profile?.full_name ?? profile?.email ?? "Team member"}
        userEmail={actorEmail}
        readOnly={!canWorkCase}
      />
    </div>
  );
}
