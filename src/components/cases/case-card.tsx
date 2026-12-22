"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, MapPin, Cat } from "lucide-react";
import { AssignCaseDialog } from "@/components/cases/assign-case-dialog";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STATUS_COLORS } from "@/lib/constants";
import type { CaseAssigneeOption } from "@/lib/cases/case-assignees";
import {
  getCaseLifecycleLabel,
  getStatusLabel,
  LIFECYCLE_STATUS_COLORS,
  toCaseLifecycleStatus,
} from "@/lib/cases/statuses";
import { formatColonyCardLocation } from "@/lib/cases/colony-notes";
import { hasActiveMedicalFlag } from "@/lib/medical-flags";
import { CaseFollowUpIndicator } from "@/components/cases/case-follow-up-indicator";
import { ClaimantReviewFlag } from "@/components/cases/claimant-review-flag";
import { NeedsClinicDateFlag } from "@/components/cases/needs-clinic-date-flag";
import type { HelpRequest } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

interface CaseCardProps {
  helpRequest: HelpRequest;
  claim?: {
    canClaim: boolean;
    onClaim: () => void;
    onUnclaim: () => void;
    userEmail: string;
    isAdmin?: boolean;
    assignees?: CaseAssigneeOption[];
  };
  /** When true, claim before opening full review (intake queue). */
  claimBeforeReview?: boolean;
  /**
   * Inquiry queue uses lifecycle labels (Open / In progress / On hold).
   * Trap queue keeps workflow milestones.
   */
  statusDisplay?: "lifecycle" | "workflow";
}

export function CaseCard({
  helpRequest: hr,
  claim,
  claimBeforeReview = false,
  statusDisplay = "workflow",
}: CaseCardProps) {
  const [assignOpen, setAssignOpen] = useState(false);
  const medical = hasActiveMedicalFlag(
    hr.medical_flags ?? [],
    hr.medical_flag_dismissed,
    hr.medical_flag_forced
  );
  const totalCats = hr.kittens_under_8_weeks + hr.cats_over_8_weeks;
  const isUnclaimed = !hr.claimed_by_email;
  const isMine = claim ? hr.claimed_by_email === claim.userEmail : false;
  const canUnclaim =
    claim && hr.claimed_by_email && (isMine || claim.isAdmin);
  const showClaimButton = claim?.canClaim && isUnclaimed;
  const canAssign =
    Boolean(claim?.isAdmin && claim.assignees && claim.assignees.length > 0) &&
    hr.status !== "closed" &&
    hr.status !== "completed" &&
    hr.status !== "inactive";
  const showAssignedToOther =
    claim && hr.claimed_by_email && !isMine && !canUnclaim && !canAssign;
  const lockOpenUntilClaim = claimBeforeReview && showClaimButton;
  const caseHref = `/case/${hr.id}`;
  const lifecycle = toCaseLifecycleStatus(hr);
  const isTrapQueueCard = statusDisplay === "workflow";
  const showWorkflowStatus = isTrapQueueCard && hr.status !== "routed_to_trap_team";
  const statusBadge =
    statusDisplay === "lifecycle" ? (
      <Badge className={cn("text-xs", LIFECYCLE_STATUS_COLORS[lifecycle])}>
        {getCaseLifecycleLabel(hr)}
      </Badge>
    ) : showWorkflowStatus ? (
      <Badge className={cn("text-xs", STATUS_COLORS[hr.status])}>
        {getStatusLabel(hr.status, "trap")}
      </Badge>
    ) : null;
  const submittedOn = formatDate(hr.created_at);

  const summary = (
    <>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-semibold">{hr.case_number}</CardTitle>
          <div className="flex min-w-0 flex-col items-end gap-1">
            {isTrapQueueCard && submittedOn ? (
              <time
                dateTime={hr.created_at}
                className="text-xs text-muted-foreground whitespace-nowrap"
              >
                {submittedOn}
              </time>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-1">
              <CaseFollowUpIndicator helpRequest={hr} />
              <ClaimantReviewFlag helpRequest={hr} />
              {medical && (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Medical
                </Badge>
              )}
              <NeedsClinicDateFlag helpRequest={hr} className="text-xs" />
              {hr.trap_school_eligible ? (
                <Badge variant="outline" className="text-xs whitespace-nowrap">
                  Trap School
                </Badge>
              ) : null}
              {isMine ? (
                <Badge className="bg-success text-xs text-success-foreground hover:bg-success">
                  Yours
                </Badge>
              ) : null}
              {statusBadge}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="font-medium">{hr.contact_name}</p>
        <div className="flex items-start gap-1 text-muted-foreground">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{formatColonyCardLocation(hr)}</span>
        </div>
        <div className="flex items-center gap-1 text-muted-foreground">
          <Cat className="h-3.5 w-3.5 shrink-0" />
          <span>
            {totalCats} still need fixing ({hr.kittens_under_8_weeks} kitten
            {hr.kittens_under_8_weeks !== 1 ? "s" : ""}, {hr.cats_over_8_weeks} adult
            {hr.cats_over_8_weeks !== 1 ? "s" : ""})
          </span>
        </div>
        {hr.claimed_by_name && (
          <p className="text-xs text-muted-foreground">Working: {hr.claimed_by_name}</p>
        )}
        {hr.assigned_team_name && (
          <p className="text-xs text-muted-foreground">Team: {hr.assigned_team_name}</p>
        )}
        {hr.follow_up_due_date && new Date(hr.follow_up_due_date) < new Date() && (
          <Badge variant="outline" className="text-warning border-warning-border">
            Follow-up overdue
          </Badge>
        )}
        {lockOpenUntilClaim && (
          <p className="text-xs text-warning-muted-foreground dark:text-warning-foreground">
            Claim this case before reviewing full details.
          </p>
        )}
      </CardContent>
    </>
  );

  return (
    <Card
      className={cn(
        "flex flex-col overflow-hidden",
        isMine && "border-success/70 ring-1 ring-success/30"
      )}
    >
      {lockOpenUntilClaim ? (
        <div className="flex-1">{summary}</div>
      ) : (
        <Link href={caseHref} className="block flex-1 transition-shadow hover:shadow-md">
          {summary}
        </Link>
      )}

      {(showClaimButton ||
        canUnclaim ||
        canAssign ||
        showAssignedToOther ||
        (claimBeforeReview && isMine)) && (
        <CardFooter className="flex-col items-stretch gap-2 border-t bg-muted/30 px-4 py-3">
          {showClaimButton && (
            <Button
              size="sm"
              className="w-full"
              onClick={(event) => {
                event.preventDefault();
                claim.onClaim();
              }}
            >
              Claim to review
            </Button>
          )}
          {claimBeforeReview && isMine && (
            <Button size="sm" variant="outline" className="w-full" asChild>
              <Link href={caseHref}>Review details</Link>
            </Button>
          )}
          {canAssign && claim?.assignees ? (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={(event) => {
                event.preventDefault();
                setAssignOpen(true);
              }}
            >
              {hr.claimed_by_email ? "Reassign" : "Assign"}
            </Button>
          ) : null}
          {canUnclaim && (
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={(event) => {
                event.preventDefault();
                claim.onUnclaim();
              }}
            >
              {isMine ? "Unclaim" : "Release claim"}
            </Button>
          )}
          {showAssignedToOther && (
            <p className="text-xs text-muted-foreground text-center">
              Assigned to {hr.claimed_by_name ?? hr.claimed_by_email}
            </p>
          )}
        </CardFooter>
      )}
      {canAssign && claim?.assignees ? (
        <AssignCaseDialog
          open={assignOpen}
          onOpenChange={setAssignOpen}
          helpRequestId={hr.id}
          caseNumber={hr.case_number}
          currentClaimedByEmail={hr.claimed_by_email}
          assignees={claim.assignees}
          preferredTeamId={hr.assigned_team_id}
        />
      ) : null}
    </Card>
  );
}
