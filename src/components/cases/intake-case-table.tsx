"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, Check, Copy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { STATUS_COLORS } from "@/lib/constants";
import { NeedsClinicDateFlag } from "@/components/cases/needs-clinic-date-flag";
import { hasActiveMedicalFlag } from "@/lib/medical-flags";
import { AssignCaseButton } from "@/components/cases/assign-case-button";
import { CaseFollowUpIndicator } from "@/components/cases/case-follow-up-indicator";
import { ClaimantReviewFlag } from "@/components/cases/claimant-review-flag";
import {
  getCaseLifecycleLabel,
  getStatusLabel,
  LIFECYCLE_STATUS_COLORS,
  toCaseLifecycleStatus,
} from "@/lib/cases/statuses";
import type { CaseAssigneeOption } from "@/lib/cases/case-assignees";
import { formatColonyCardLocation } from "@/lib/cases/colony-notes";
import { formatDateTime } from "@/lib/utils";
import { postCaseClaim } from "@/lib/cases/case-claim-api";
import type { HelpRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can fail without permission; leave button in default state.
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 shrink-0 gap-1 px-2 text-xs"
      aria-label={`Copy ${email}`}
      title="Copy email"
      onClick={(event) => {
        event.stopPropagation();
        void copyEmail();
      }}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-primary" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          Copy
        </>
      )}
    </Button>
  );
}

interface IntakeCaseTableProps {
  cases: HelpRequest[];
  canClaim: boolean;
  userEmail: string;
  isAdmin?: boolean;
  statusLabelContext?: "trap" | "default";
  claimBeforeReview?: boolean;
  assignees?: CaseAssigneeOption[];
}

export function IntakeCaseTable({
  cases,
  canClaim,
  userEmail,
  isAdmin = false,
  statusLabelContext = "default",
  claimBeforeReview = false,
  assignees = [],
}: IntakeCaseTableProps) {
  const router = useRouter();

  async function mutateCaseClaim(caseId: string, action: "claim" | "unclaim") {
    const response = await postCaseClaim(caseId, action);
    if (response.ok) {
      router.refresh();
    }
  }

  const columns = useMemo((): DataTableColumn<HelpRequest>[] => {
    return [
      {
        id: "case_number",
        label: "Case #",
        sortValue: (helpRequest) => helpRequest.case_number,
        render: (helpRequest) => {
          const medical = hasActiveMedicalFlag(
            helpRequest.medical_flags ?? [],
            helpRequest.medical_flag_dismissed,
            helpRequest.medical_flag_forced
          );
          const isMine = helpRequest.claimed_by_email === userEmail;
          const lockOpen = claimBeforeReview && !helpRequest.claimed_by_email;
          return (
            <div className="flex items-center gap-1.5">
              {lockOpen ? (
                <span className="font-medium">{helpRequest.case_number}</span>
              ) : (
                <Link
                  href={`/case/${helpRequest.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  {helpRequest.case_number}
                </Link>
              )}
              <CaseFollowUpIndicator helpRequest={helpRequest} />
              <ClaimantReviewFlag helpRequest={helpRequest} />
              {medical && (
                <Badge variant="destructive" className="gap-1 text-xs whitespace-nowrap">
                  <AlertTriangle className="h-3 w-3" />
                  Medical
                </Badge>
              )}
              <NeedsClinicDateFlag helpRequest={helpRequest} className="text-xs" />
              {helpRequest.trap_school_eligible ? (
                <Badge variant="outline" className="text-xs whitespace-nowrap">
                  Trap School
                </Badge>
              ) : null}
              {isMine ? (
                <Badge className="bg-success text-xs text-success-foreground hover:bg-success">
                  Yours
                </Badge>
              ) : null}
            </div>
          );
        },
      },
      {
        id: "status",
        label: "Status",
        sortValue: (helpRequest) =>
          statusLabelContext === "trap"
            ? getStatusLabel(helpRequest.status, "trap")
            : getCaseLifecycleLabel(helpRequest),
        render: (helpRequest) => {
          if (statusLabelContext === "trap") {
            return (
              <Badge
                className={cn("text-xs whitespace-nowrap", STATUS_COLORS[helpRequest.status])}
              >
                {getStatusLabel(helpRequest.status, "trap")}
              </Badge>
            );
          }
          const lifecycle = toCaseLifecycleStatus(helpRequest);
          return (
            <Badge
              className={cn("text-xs whitespace-nowrap", LIFECYCLE_STATUS_COLORS[lifecycle])}
            >
              {getCaseLifecycleLabel(helpRequest)}
            </Badge>
          );
        },
      },
      {
        id: "location",
        label: "Location",
        wrap: true,
        sortValue: (helpRequest) => formatColonyCardLocation(helpRequest),
        render: (helpRequest) => (
          <span className="text-muted-foreground">
            {formatColonyCardLocation(helpRequest)}
          </span>
        ),
      },
      {
        id: "kittens",
        label: "Kittens (<4 mo)",
        sortValue: (helpRequest) => helpRequest.kittens_under_8_weeks ?? 0,
        render: (helpRequest) => helpRequest.kittens_under_8_weeks ?? 0,
      },
      {
        id: "adults",
        label: "Adults (4+ mo)",
        sortValue: (helpRequest) => helpRequest.cats_over_8_weeks ?? 0,
        render: (helpRequest) => helpRequest.cats_over_8_weeks ?? 0,
      },
      {
        id: "cats_total",
        label: "Total",
        sortValue: (helpRequest) =>
          (helpRequest.kittens_under_8_weeks ?? 0) + (helpRequest.cats_over_8_weeks ?? 0),
        render: (helpRequest) =>
          (helpRequest.kittens_under_8_weeks ?? 0) + (helpRequest.cats_over_8_weeks ?? 0),
      },
      {
        id: "team",
        label: "Team",
        sortValue: (helpRequest) => helpRequest.assigned_team_name ?? "",
        render: (helpRequest) => (
          <span className="text-muted-foreground">{helpRequest.assigned_team_name ?? "—"}</span>
        ),
      },
      {
        id: "working",
        label: "Working",
        wrap: true,
        sortValue: (helpRequest) =>
          helpRequest.claimed_by_name ??
          helpRequest.claimed_by_email ??
          helpRequest.assigned_to ??
          "",
        render: (helpRequest) =>
          helpRequest.claimed_by_name ??
          helpRequest.claimed_by_email ??
          helpRequest.assigned_to ??
          "—",
      },
      {
        id: "submitter_email",
        label: "Submitter email",
        defaultWidth: 240,
        minWidth: 160,
        wrap: true,
        sortValue: (helpRequest) => helpRequest.contact_email ?? "",
        render: (helpRequest) => {
          const email = helpRequest.contact_email?.trim();
          if (!email) {
            return <span className="text-muted-foreground">—</span>;
          }
          const submitterName =
            [helpRequest.contact_first_name, helpRequest.contact_last_name]
              .filter(Boolean)
              .join(" ")
              .trim() || helpRequest.contact_name?.trim();

          return (
            <div className="flex min-w-0 items-start gap-2">
              <div className="min-w-0 flex-1">
                {submitterName ? (
                  <p className="truncate text-sm font-medium leading-tight">{submitterName}</p>
                ) : null}
                <a
                  href={`mailto:${email}`}
                  className="block truncate text-sm text-primary hover:underline"
                  title={email}
                >
                  {email}
                </a>
              </div>
              <CopyEmailButton email={email} />
            </div>
          );
        },
      },
      {
        id: "submitted",
        label: "Submitted",
        sortValue: (helpRequest) => helpRequest.created_at,
        render: (helpRequest) => (
          <span className="text-muted-foreground">{formatDateTime(helpRequest.created_at)}</span>
        ),
      },
      {
        id: "actions",
        label: "Actions",
        hideable: false,
        render: (helpRequest) => {
          const isMine = helpRequest.claimed_by_email === userEmail;
          const isUnclaimed = !helpRequest.claimed_by_email;
          const canUnclaim =
            helpRequest.claimed_by_email && (isMine || isAdmin);
          const canAssign =
            isAdmin &&
            assignees.length > 0 &&
            helpRequest.status !== "closed" &&
            helpRequest.status !== "completed" &&
            helpRequest.status !== "inactive";
          const lockOpen = claimBeforeReview && isUnclaimed;
          return (
            <div className="flex flex-wrap gap-2">
              {lockOpen ? null : (
                <Button asChild size="sm" variant="outline">
                  <Link href={`/case/${helpRequest.id}`}>
                    {claimBeforeReview && isMine ? "Review" : "Open"}
                  </Link>
                </Button>
              )}
              {canClaim && isUnclaimed && (
                <Button
                  size="sm"
                  onClick={() => mutateCaseClaim(helpRequest.id, "claim")}
                >
                  Claim to review
                </Button>
              )}
              {canAssign ? (
                <AssignCaseButton
                  helpRequestId={helpRequest.id}
                  caseNumber={helpRequest.case_number}
                  claimedByEmail={helpRequest.claimed_by_email}
                  assignedTeamId={helpRequest.assigned_team_id}
                  assignees={assignees}
                />
              ) : null}
              {canUnclaim && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => mutateCaseClaim(helpRequest.id, "unclaim")}
                >
                  {isMine ? "Unclaim" : "Release"}
                </Button>
              )}
              {helpRequest.claimed_by_email && !isMine && !canUnclaim && !canAssign && (
                <span className="self-center text-xs text-muted-foreground">Assigned</span>
              )}
            </div>
          );
        },
      },
    ];
  }, [canClaim, userEmail, isAdmin, statusLabelContext, claimBeforeReview, assignees]);

  return (
    <DataTable
      tableId={statusLabelContext === "trap" ? "trap-queue-cases" : "intake-cases"}
      columns={columns}
      rows={cases}
      getRowKey={(helpRequest) => helpRequest.id}
      emptyMessage="No cases match your filters."
      searchPlaceholder="Search cases…"
    />
  );
}
