"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { formatPhoneNumber } from "@/lib/phone";
import { Z_INDEX } from "@/lib/z-index";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/layout/page-header";
import { ControlSearch, PageControlBar } from "@/components/layout/page-control-bar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getApiErrorMessage } from "@/lib/api/errors";
import { sortTrapTeams } from "@/lib/trap-teams/sort-teams";
import { getEmailValidationError, parsePrimaryEmail } from "@/lib/email-utils";
import {
  requirementsForRole,
  requirementLabel,
  missingRequirementsForRole,
  missingRequirementsForApplicationApproval,
  missingAdminVerifiableRequirementsForRole,
  rolesNeedingTnvrCert,
  TEAM_ASSIGNMENT_REQUIREMENT_FIELDS,
  type RequirementField,
} from "@/lib/volunteers/role-requirements";
import {
  filterSignupRoleDescriptions,
  signupVolunteerRoleOptions,
  volunteerRoleLabel,
} from "@/lib/volunteers/role-catalog";
import { volunteerRequirementSource } from "@/lib/volunteers/requirement-source";
import { canAssignVolunteerToTeam, getTeamEligibleVolunteers, hasTrapTeamMemberRoles } from "@/lib/volunteers/eligibility";
import { findTrapTeamForZip } from "@/lib/cases/assign-team-by-zip";
import {
  applicationMatchesFilter,
  applicationStatusFilterHelp,
  APPLICATION_SORT_OPTIONS,
  countApplicationsNeedingAttention,
  getApplicationReviewContext,
  canApproveImportedVolunteerWithPendingTraining,
  requirementSourceForApplication,
  sortVolunteerApplications,
  type ApplicationReviewContext,
  type ApplicationSortKey,
  type ApplicationStatusFilter,
  type ApplicationViewMode,
} from "@/lib/volunteers/application-review";
import { cn, formatDate } from "@/lib/utils";
import { isKnownUserRole, TNVR_ROLES } from "@/lib/constants";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { useColumnLayout } from "@/hooks/use-column-layout";
import type {
  VolunteerApplication,
  VolunteerApplicationStaffNote,
  VolunteerApplicationStatus,
  TrapTeam,
  VolunteerRole,
  VolunteerRoleRequest,
  Profile,
  RoleDescription,
  UserRole,
} from "@/lib/types";
import { ApplicationCertificatePanel } from "@/components/volunteers/application-certificate-panel";
import { VolunteerAddDialog } from "@/components/volunteers/volunteer-add-dialog";
import { VolunteerContactFieldsForm,
  type VolunteerContactFormValues,
} from "@/components/volunteers/volunteer-contact-fields-form";
import { VolunteerRoleCheckboxList } from "@/components/volunteers/volunteer-role-checkbox-list";
import { VolunteerStaffNotes } from "@/components/volunteers/volunteer-staff-notes";
import { volunteerContactFromApplication } from "@/lib/volunteers/contact-fields";
import {
  applicationDuplicateReasonLabels,
  applicationIdsInDuplicateGroups,
  findDuplicateApplicationGroups,
} from "@/lib/volunteers/find-duplicate-applications";
import {
  duplicatePairKeysForIds,
} from "@/lib/admin/dismissed-duplicates";
import {
  duplicateReasonLabels,
  findDuplicateProfileGroups,
} from "@/lib/admin/find-duplicate-profiles";
import { VolunteerDuplicatesDialog } from "@/components/volunteers/volunteer-duplicates-dialog";
import { VolunteerRoleRequestsPanel } from "@/components/volunteers/volunteer-role-requests-panel";
import { VolunteersAdminMenu } from "@/components/volunteers/volunteers-admin-menu";
import { AdminDuplicateAccountsDialog } from "@/components/admin/admin-duplicate-accounts-dialog";
import {
  Check,
  ChevronDown,
  X,
  MessageCircle,
  Trash2,
  AlertTriangle,
  KeyRound,
  LayoutGrid,
  Table2,
  UserMinus,
  Pencil,
  GitMerge,
  Info,
  Columns3,
  MoreHorizontal,
} from "lucide-react";

const TNVR_FIELD_INTEREST_FILTER = "tnvr_field";
const VOLUNTEER_APPLICATIONS_TABLE_ID = "volunteer-applications";

function latestAdminNotePreview(
  app: VolunteerApplication,
  notesByApplicationId: Record<string, VolunteerApplicationStaffNote[]>
): string | null {
  const thread = notesByApplicationId[app.id] ?? [];
  const latestThreadNote = [...thread].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )[0];
  const text = (latestThreadNote?.body ?? app.admin_notes ?? "").trim();
  return text || null;
}

function ApplicationColumnsMenu({
  columns,
  orderedColumnIds,
  hiddenColumnIds,
  setColumnHidden,
  showAllColumns,
}: {
  columns: DataTableColumn<VolunteerApplication>[];
  orderedColumnIds: string[];
  hiddenColumnIds: string[];
  setColumnHidden: (columnId: string, hidden: boolean) => void;
  showAllColumns: () => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const hiddenSet = useMemo(() => new Set(hiddenColumnIds), [hiddenColumnIds]);
  const columnById = useMemo(
    () => new Map(columns.map((column) => [column.id, column])),
    [columns]
  );
  const visibleCount = orderedColumnIds.filter((id) => !hiddenSet.has(id)).length;

  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Columns"
      >
        <Columns3 className="h-4 w-4 mr-1" />
        Columns
      </Button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-2 w-72 max-h-80 overflow-y-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Show columns
            </p>
            {hiddenColumnIds.length > 0 ? (
              <button
                type="button"
                className="text-xs text-primary hover:underline"
                onClick={showAllColumns}
              >
                Show all
              </button>
            ) : null}
          </div>
          <div className="space-y-2">
            {orderedColumnIds.map((columnId) => {
              const column = columnById.get(columnId);
              if (!column) return null;
              const hideable = column.hideable !== false;
              const checked = !hiddenSet.has(column.id);
              const onlyVisible = checked && visibleCount === 1;
              const label =
                column.labelText?.trim() ||
                (typeof column.label === "string" ? column.label : column.id);
              return (
                <div key={column.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`volunteer-apps-col-${column.id}`}
                    checked={checked}
                    disabled={!hideable || onlyVisible}
                    onCheckedChange={(value) =>
                      setColumnHidden(column.id, value !== true)
                    }
                  />
                  <Label
                    htmlFor={`volunteer-apps-col-${column.id}`}
                    className="font-normal"
                  >
                    {label}
                  </Label>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Applies to both card and table views.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function StatusFilterInfoTip({ filter }: { filter: ApplicationStatusFilter }) {
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLParagraphElement>(null);
  const hoverCapableRef = useRef(false);
  const panelId = useId();
  const help = applicationStatusFilterHelp(filter);

  useEffect(() => {
    hoverCapableRef.current = window.matchMedia(
      "(hover: hover) and (pointer: fine)"
    ).matches;
  }, []);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPanelStyle(null);
      return;
    }

    function updatePosition() {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const width = Math.min(22 * 16, window.innerWidth - 16);
      const left = Math.min(
        Math.max(8, rect.right - width),
        window.innerWidth - width - 8
      );
      setPanelStyle({
        position: "fixed",
        top: rect.bottom + 8,
        left,
        width,
        zIndex: Z_INDEX.helpTip,
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, filter]);

  useEffect(() => {
    if (!open) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onMouseEnter={() => {
        if (hoverCapableRef.current) setOpen(true);
      }}
      onMouseLeave={() => {
        if (hoverCapableRef.current) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label="About this status filter"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
      >
        <Info className="h-4 w-4" aria-hidden />
      </button>
      {open && panelStyle && typeof document !== "undefined"
        ? createPortal(
            <p
              ref={panelRef}
              id={panelId}
              role="note"
              style={panelStyle}
              className="rounded-md border bg-popover px-3 py-2 text-sm font-normal leading-relaxed text-popover-foreground shadow-md"
              onMouseEnter={() => {
                if (hoverCapableRef.current) setOpen(true);
              }}
              onMouseLeave={() => {
                if (hoverCapableRef.current) setOpen(false);
              }}
            >
              {help}
            </p>,
            document.body
          )
        : null}
    </div>
  );
}

function uniqueVolunteerContacts(
  applications: VolunteerApplication[],
  profilesByEmail: Record<string, Profile>
): { name: string; email: string; phone: string }[] {
  const seen = new Set<string>();
  const contacts: { name: string; email: string; phone: string }[] = [];

  for (const application of applications) {
    const linked =
      profilesByEmail[application.email.toLowerCase()] ??
      Object.values(profilesByEmail).find(
        (profile) => profile.email.toLowerCase() === application.email.toLowerCase()
      );
    const email = (linked?.email ?? application.email).trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    contacts.push({
      name: (linked?.full_name ?? application.full_name).trim() || email,
      email,
      phone: formatPhoneNumber(linked?.phone ?? application.phone),
    });
  }

  return contacts;
}

interface VolunteersManagerProps {
  applications: VolunteerApplication[];
  teams: TrapTeam[];
  profilesByEmail: Record<string, Profile>;
  roleRequests?: VolunteerRoleRequest[];
  roleDescriptions?: RoleDescription[];
  staffNotesByApplicationId?: Record<string, VolunteerApplicationStaffNote[]>;
  currentUserId?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  /** Sorted `idA:idB` keys for application pairs already marked keep-both. */
  dismissedApplicationPairKeys?: string[];
  /** Sorted `idA:idB` keys for profile pairs already marked keep-both. */
  dismissedProfilePairKeys?: string[];
}

/** Compact collapsible block used in the review dialog. */
function ReviewCollapsibleSection({
  title,
  description,
  defaultOpen = false,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-lg border bg-muted/20">
      <button
        type="button"
        className="flex w-full items-start gap-3 px-4 py-3 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium">{title}</p>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <ChevronDown
          className={cn(
            "mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      {open ? <div className="space-y-4 border-t px-4 py-3">{children}</div> : null}
    </div>
  );
}

/** Non-collapsible bordered section for the review dialog. */
function ReviewSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-warning-muted text-warning-muted-foreground",
  approved: "bg-success-muted text-success-muted-foreground",
  rejected: "bg-destructive-muted text-destructive-muted-foreground",
  needs_followup: "bg-warning-muted text-warning-muted-foreground",
  inactive: "bg-muted text-foreground",
};

const APPLICATION_STATUS_OPTIONS: { value: VolunteerApplicationStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "needs_followup", label: "Needs follow-up" },
  { value: "approved", label: "Approved" },
  { value: "inactive", label: "Inactive" },
  { value: "rejected", label: "Rejected" },
];

function usesEditOpenAction(status: VolunteerApplicationStatus) {
  return status === "approved" || status === "inactive";
}

function applicationStatusLabel(status: VolunteerApplicationStatus): string {
  return APPLICATION_STATUS_OPTIONS.find((option) => option.value === status)?.label
    ?? status.replace(/_/g, " ");
}

/** Single chip for list cards/tables — prefer actionable attention over raw status. */
function applicationListBadge(
  app: VolunteerApplication,
  context: ApplicationReviewContext
): { label: string; className: string } {
  if (context.attentionLabel) {
    if (context.isRoleExpansion && !context.rolesReady) {
      return {
        label: context.attentionLabel,
        className: "border-warning bg-warning-muted text-warning-muted-foreground",
      };
    }
    if (app.status === "rejected") {
      return {
        label: context.attentionLabel,
        className: "border-destructive-border bg-destructive-muted text-destructive-muted-foreground",
      };
    }
    if (context.hasPendingTraining || /requirements pending|training pending/i.test(context.attentionLabel)) {
      return {
        label: context.attentionLabel,
        className: "border-warning bg-warning-muted text-warning-muted-foreground",
      };
    }
    return {
      label: context.attentionLabel,
      className: "border-primary/30 bg-primary/5 text-primary",
    };
  }

  return {
    label: applicationStatusLabel(app.status),
    className: STATUS_COLORS[app.status] ?? "",
  };
}

const ADMIN_CHECKBOX_FIELDS = [
  { key: "liability_waiver_signed", label: "Liability waiver" },
  { key: "policy_signed", label: "Policy Acknowledgement" },
  { key: "shadow_completed", label: "Shadow Completed" },
  { key: "intake_training", label: "Intake Training" },
  { key: "tnvr_certificate_uploaded", label: "TNVR Certificate" },
  { key: "event_crash_course", label: "Event Crash Course" },
  { key: "adoption_training", label: "Adoption Training" },
] as const;

function requirementFieldsForRoles(
  roles: VolunteerRole[],
  catalog: RoleDescription[]
): RequirementField[] {
  const fields = new Set<RequirementField>();
  for (const role of roles) {
    for (const field of requirementsForRole(role, catalog)) {
      fields.add(field);
    }
  }
  return Array.from(fields);
}

function requirementFieldsForReview(
  roles: VolunteerRole[],
  catalog: RoleDescription[],
  options: { assigningTrapTeam: boolean }
): RequirementField[] {
  const fields = new Set(requirementFieldsForRoles(roles, catalog));
  if (options.assigningTrapTeam || rolesNeedingTnvrCert(roles)) {
    for (const field of TEAM_ASSIGNMENT_REQUIREMENT_FIELDS) {
      fields.add(field);
    }
  }
  return Array.from(fields);
}

export function VolunteersManager({
  applications,
  teams,
  profilesByEmail,
  roleRequests = [],
  roleDescriptions = [],
  staffNotesByApplicationId = {},
  currentUserId = "",
  currentUserName = "Admin",
  currentUserEmail = "",
  dismissedApplicationPairKeys = [],
  dismissedProfilePairKeys = [],
}: VolunteersManagerProps) {
  const router = useRouter();
  const [reviewingApplicationId, setReviewingApplicationId] = useState<string | null>(null);
  const [staffNotes, setStaffNotes] = useState(staffNotesByApplicationId);

  useEffect(() => {
    setStaffNotes((prev) => {
      const merged: Record<string, VolunteerApplicationStaffNote[]> = {
        ...staffNotesByApplicationId,
      };
      for (const [applicationId, localNotes] of Object.entries(prev)) {
        const serverNotes = merged[applicationId] ?? [];
        const serverIds = new Set(serverNotes.map((note) => note.id));
        const pendingLocal = localNotes.filter(
          (note) => note.id.startsWith("optimistic-") || !serverIds.has(note.id)
        );
        if (pendingLocal.length > 0) {
          merged[applicationId] = [...serverNotes, ...pendingLocal];
        }
      }
      return merged;
    });
  }, [staffNotesByApplicationId]);
  const [applicationPatches, setApplicationPatches] = useState<
    Record<string, Partial<VolunteerApplication>>
  >({});
  const [roleRequestPatches, setRoleRequestPatches] = useState<
    Record<string, Partial<VolunteerRoleRequest>>
  >({});
  const [localDismissedApplicationKeys, setLocalDismissedApplicationKeys] = useState<string[]>(
    dismissedApplicationPairKeys
  );
  const [localDismissedProfileKeys, setLocalDismissedProfileKeys] = useState<string[]>(
    dismissedProfilePairKeys
  );

  useEffect(() => {
    setLocalDismissedApplicationKeys((current) =>
      Array.from(new Set([...current, ...dismissedApplicationPairKeys]))
    );
  }, [dismissedApplicationPairKeys]);

  useEffect(() => {
    setLocalDismissedProfileKeys((current) =>
      Array.from(new Set([...current, ...dismissedProfilePairKeys]))
    );
  }, [dismissedProfilePairKeys]);

  const dismissedApplicationKeySet = useMemo(
    () => new Set(localDismissedApplicationKeys),
    [localDismissedApplicationKeys]
  );
  const dismissedProfileKeySet = useMemo(
    () => new Set(localDismissedProfileKeys),
    [localDismissedProfileKeys]
  );
  const [filter, setFilter] = useState<ApplicationStatusFilter>("all");
  const [viewMode, setViewMode] = useState<ApplicationViewMode>("cards");
  const [sortKey, setSortKey] = useState<ApplicationSortKey>("applied_desc");
  const [interestFilter, setInterestFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [approvalRoleEdits, setApprovalRoleEdits] = useState<Record<string, VolunteerRole[]>>({});
  const [managedRoleEdits, setManagedRoleEdits] = useState<Record<string, VolunteerRole[]>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [updatingField, setUpdatingField] = useState<string | null>(null);
  const [actionNotes, setActionNotes] = useState<Record<string, string>>({});
  const [emailEdits, setEmailEdits] = useState<Record<string, string>>({});
  const [nameEdits, setNameEdits] = useState<Record<string, string>>({});
  const [savingEmailId, setSavingEmailId] = useState<string | null>(null);
  const [resettingPasswordId, setResettingPasswordId] = useState<string | null>(null);
  const [contactEdits, setContactEdits] = useState<Record<string, VolunteerContactFormValues>>({});
  const [pendingReviewId, setPendingReviewId] = useState<string | null>(null);
  const [reviewPlatformRole, setReviewPlatformRole] = useState<UserRole | "none">("volunteer");
  const [reviewTeamId, setReviewTeamId] = useState("none");
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [accountMergeOpen, setAccountMergeOpen] = useState(false);

  const roleCatalog = useMemo(() => roleDescriptions, [roleDescriptions]);

  const mergedApplications = useMemo(
    () =>
      applications.map((application) => ({
        ...application,
        ...applicationPatches[application.id],
      })),
    [applications, applicationPatches]
  );

  const mergedRoleRequests = useMemo(
    () =>
      roleRequests.map((request) => ({
        ...request,
        ...roleRequestPatches[request.id],
      })),
    [roleRequests, roleRequestPatches]
  );

  const reviewingApplication = useMemo(
    () => mergedApplications.find((application) => application.id === reviewingApplicationId) ?? null,
    [mergedApplications, reviewingApplicationId]
  );

  const profilesList = useMemo(() => Object.values(profilesByEmail), [profilesByEmail]);

  const teamEligibleProfiles = useMemo(
    () => getTeamEligibleVolunteers(mergedApplications, profilesList),
    [mergedApplications, profilesList]
  );

  const applicationRoleOptions = useMemo(
    () => signupVolunteerRoleOptions(roleCatalog),
    [roleCatalog]
  );

  function roleLabel(role: VolunteerRole) {
    return volunteerRoleLabel(role, roleCatalog);
  }

  function getReviewContext(application: VolunteerApplication) {
    return getApplicationReviewContext(
      application,
      profilesByEmail,
      mergedRoleRequests,
      roleCatalog,
      profilesList
    );
  }

  function contactForApp(
    app: VolunteerApplication,
    linkedProfile?: Profile
  ): VolunteerContactFormValues {
    if (contactEdits[app.id]) return contactEdits[app.id];

    const fromApp = volunteerContactFromApplication(app);
    return {
      full_name: fromApp.full_name ?? "",
      email: fromApp.email ?? "",
      phone: formatPhoneNumber(fromApp.phone ?? linkedProfile?.phone),
      birthday: fromApp.birthday ?? linkedProfile?.birthday ?? "",
      home_street: fromApp.home_street ?? linkedProfile?.home_street ?? "",
      home_city: fromApp.home_city ?? linkedProfile?.home_city ?? "",
      home_state: fromApp.home_state ?? linkedProfile?.home_state ?? "",
      home_zip: fromApp.home_zip ?? linkedProfile?.home_zip ?? "",
      home_county: fromApp.home_county ?? linkedProfile?.home_county ?? "",
    };
  }

  function approvalRolesForApp(app: VolunteerApplication): VolunteerRole[] {
    return approvalRoleEdits[app.id] ?? app.roles_requested ?? [];
  }

  function toggleApprovalRole(appId: string, role: VolunteerRole) {
    setApprovalRoleEdits((current) => {
      const existing = current[appId];
      const base = existing ?? mergedApplications.find((entry) => entry.id === appId)?.roles_requested ?? [];
      const next = base.includes(role)
        ? base.filter((entry) => entry !== role)
        : [...base, role];
      return { ...current, [appId]: next };
    });
  }

  function managedRolesForApp(appId: string, approvedRoles: VolunteerRole[]): VolunteerRole[] {
    return managedRoleEdits[appId] ?? approvedRoles;
  }

  function toggleManagedRole(appId: string, role: VolunteerRole, approvedRoles: VolunteerRole[]) {
    setManagedRoleEdits((current) => {
      const base = current[appId] ?? approvedRoles;
      const next = base.includes(role)
        ? base.filter((entry) => entry !== role)
        : [...base, role];
      return { ...current, [appId]: next };
    });
  }

  function additionalRolesReady(
    app: VolunteerApplication,
    context: ApplicationReviewContext,
    roles: VolunteerRole[]
  ): boolean {
    if (roles.length === 0) return false;
    const source = requirementSourceForApplication(app, context);
    return roles.every(
      (role) => missingAdminVerifiableRequirementsForRole(role, source, roleCatalog).length === 0
    );
  }

  function approvalRolesReady(
    app: VolunteerApplication,
    context: ApplicationReviewContext,
    roles: VolunteerRole[]
  ): boolean {
    if (roles.length === 0) return false;
    if (canApproveImportedVolunteerWithPendingTraining(app, roles)) return true;
    return context.allRequirementsMet;
  }

  const reviewingContext = useMemo(
    () => (reviewingApplication ? getReviewContext(reviewingApplication) : null),
    [reviewingApplication, profilesByEmail, mergedRoleRequests, roleCatalog, profilesList]
  );

  useEffect(() => {
    if (!pendingReviewId) return;
    const app = mergedApplications.find((entry) => entry.id === pendingReviewId);
    if (app) {
      setReviewingApplicationId(app.id);
      setPendingReviewId(null);
    }
  }, [mergedApplications, pendingReviewId]);

  useEffect(() => {
    const profile = reviewingContext?.linkedProfile;
    const app = reviewingApplication;
    if (!profile) {
      setReviewPlatformRole("volunteer");
      const zipMatch = app ? findTrapTeamForZip(app.home_zip, teams) : null;
      setReviewTeamId(zipMatch?.id ?? "none");
      return;
    }
    setReviewPlatformRole(isKnownUserRole(profile.role) ? profile.role : "volunteer");
    if (profile.team_id) {
      setReviewTeamId(profile.team_id);
      return;
    }
    const zipMatch = findTrapTeamForZip(profile.home_zip ?? app?.home_zip, teams);
    setReviewTeamId(zipMatch?.id ?? "none");
  }, [reviewingContext?.linkedProfile, reviewingApplication, teams]);

  const attentionCount = useMemo(
    () =>
      countApplicationsNeedingAttention(
        mergedApplications,
        profilesByEmail,
        mergedRoleRequests,
        roleCatalog
      ),
    [mergedApplications, profilesByEmail, mergedRoleRequests, roleCatalog]
  );

  const duplicateApplicationGroups = useMemo(
    () => findDuplicateApplicationGroups(mergedApplications, dismissedApplicationKeySet),
    [mergedApplications, dismissedApplicationKeySet]
  );

  const duplicateApplicationIds = useMemo(
    () => applicationIdsInDuplicateGroups(duplicateApplicationGroups),
    [duplicateApplicationGroups]
  );

  const duplicateProfileGroups = useMemo(
    () => findDuplicateProfileGroups(profilesList, dismissedProfileKeySet),
    [profilesList, dismissedProfileKeySet]
  );

  const duplicateApplicationCount = duplicateApplicationIds.size;
  const hasDuplicateAlerts =
    duplicateApplicationGroups.length > 0 || duplicateProfileGroups.length > 0;

  const filtered = useMemo(() => {
    let results = mergedApplications.filter((application) =>
      applicationMatchesFilter(
        application,
        filter,
        profilesByEmail,
        mergedRoleRequests,
        roleCatalog,
        duplicateApplicationIds
      )
    );

    if (interestFilter !== "all") {
      results = results.filter((application) => {
        const context = getReviewContext(application);
        if (interestFilter === TNVR_FIELD_INTEREST_FILTER) {
          return context.rolesToReview.some((role) => TNVR_ROLES.includes(role));
        }
        return context.rolesToReview.includes(interestFilter as VolunteerRole);
      });
    }

    const query = searchQuery.trim().toLowerCase();
    if (query) {
      results = results.filter((application) =>
        [
          application.full_name,
          application.email,
          application.phone,
          application.status,
          ...(application.roles_requested ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query)
      );
    }

    return sortVolunteerApplications(
      results,
      sortKey,
      profilesByEmail,
      mergedRoleRequests,
      roleCatalog
    );
  }, [
    mergedApplications,
    filter,
    interestFilter,
    searchQuery,
    sortKey,
    profilesByEmail,
    mergedRoleRequests,
    roleCatalog,
    duplicateApplicationIds,
  ]);

  const filteredContacts = useMemo(
    () => uniqueVolunteerContacts(filtered, profilesByEmail),
    [filtered, profilesByEmail]
  );

  function notesForApp(app: VolunteerApplication) {
    return actionNotes[app.id] ?? "";
  }

  function emailForApp(app: VolunteerApplication, linkedProfile?: Profile) {
    return contactForApp(app, linkedProfile).email;
  }

  function nameForApp(app: VolunteerApplication) {
    return nameEdits[app.id] ?? app.full_name;
  }

  function showActionError(message: string) {
    setActionError(message);
  }

  function clearActionError() {
    setActionError(null);
  }

  function closeReviewDialog() {
    setReviewingApplicationId(null);
    setReviewTeamId("none");
    setManagedRoleEdits({});
    setContactEdits({});
    setApplicationPatches({});
    setRoleRequestPatches({});
  }

  async function provisionLoginAccount(
    app: VolunteerApplication,
    linkedProfile?: Profile
  ): Promise<"ok" | "warning" | "error"> {
    clearActionError();
    setActingId(app.id);
    const contact = contactForApp(app, linkedProfile);
    const response = await fetch("/api/volunteers/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationId: app.id,
        teamId: reviewTeamId === "none" ? null : reviewTeamId,
        email: contact.email,
        volunteer_roles: approvalRolesForApp(app),
        platformRole: reviewPlatformRole !== "none" ? reviewPlatformRole : "volunteer",
      }),
    });
    const result = await response.json().catch(() => null);
    setActingId(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to create volunteer login account"));
      return "error";
    }
    if (result?.warning) {
      showActionError(result.warning);
      router.refresh();
      return "warning";
    }
    clearActionError();
    router.refresh();
    return "ok";
  }

  async function saveVolunteerChanges(
    app: VolunteerApplication,
    context: ApplicationReviewContext
  ) {
    const linkedProfile = context.linkedProfile;
    const contact = contactForApp(app, linkedProfile);
    const emailError = getEmailValidationError(contact.email);
    if (emailError) {
      showActionError(emailError);
      return;
    }

    clearActionError();
    setSavingEmailId(app.id);

    const payload: Record<string, unknown> = {
      applicationId: app.id,
      fullName: contact.full_name.trim(),
      email: contact.email.trim(),
      phone: contact.phone.trim() || null,
      birthday: contact.birthday.trim() || null,
      homeStreet: contact.home_street.trim() || null,
      homeCity: contact.home_city.trim() || null,
      homeState: contact.home_state.trim() || null,
      homeZip: contact.home_zip.trim() || null,
      homeCounty: contact.home_county.trim() || null,
    };

    const isApprovedWithProfile = app.status === "approved" && Boolean(linkedProfile);
    if (!isApprovedWithProfile) {
      payload.roles = approvalRolesForApp(app);
    }

    const response = await fetch("/api/volunteers/update-details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      setSavingEmailId(null);
      showActionError(getApiErrorMessage(result, "Unable to save volunteer details"));
      return;
    }

    if (linkedProfile) {
      const profilePayload: Record<string, unknown> = { userId: linkedProfile.id };
      const nextPlatformRole = reviewPlatformRole === "none" ? null : reviewPlatformRole;
      const nextTeamId = reviewTeamId === "none" ? null : reviewTeamId;

      if (nextPlatformRole && nextPlatformRole !== linkedProfile.role) {
        profilePayload.role = nextPlatformRole;
      }
      if (nextTeamId !== linkedProfile.team_id) {
        profilePayload.teamId = nextTeamId;
      }

      if (Object.keys(profilePayload).length > 1) {
        const profileResponse = await fetch("/api/admin/profiles/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(profilePayload),
        });
        const profileResult = await profileResponse.json().catch(() => null);
        if (!profileResponse.ok) {
          setSavingEmailId(null);
          showActionError(getApiErrorMessage(profileResult, "Unable to save profile settings"));
          return;
        }
      }
    }

    setContactEdits((current) => {
      const next = { ...current };
      delete next[app.id];
      return next;
    });
    setSavingEmailId(null);
    router.refresh();

    if (app.status === "approved" && !linkedProfile) {
      const provisionResult = await provisionLoginAccount(app);
      if (provisionResult !== "ok") return;
    }

    clearActionError();
    closeReviewDialog();
  }

  async function handleAction(
    id: string,
    action: "approve" | "reject" | "followup" | "inactive",
    adminNotes?: string,
    email?: string,
    volunteerRoles?: VolunteerRole[]
  ) {
    clearActionError();
    setActingId(id);
    if (action === "approve") {
      const emailToUse = email ?? emailEdits[id];
      const validationError = emailToUse ? getEmailValidationError(emailToUse) : null;
      if (validationError) {
        setActingId(null);
        showActionError(validationError);
        return;
      }

      const response = await fetch("/api/volunteers/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: id,
          teamId: reviewTeamId === "none" ? null : reviewTeamId,
          email: emailToUse,
          volunteer_roles: volunteerRoles,
          platformRole: reviewPlatformRole !== "none" ? reviewPlatformRole : "volunteer",
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to approve volunteer"));
        return;
      }
      if (result?.warning) {
        showActionError(result.warning);
        router.refresh();
        return;
      }
      clearActionError();
    } else {
      const status =
        action === "reject" ? "rejected" : action === "inactive" ? "inactive" : "needs_followup";
      const response = await fetch("/api/volunteers/update-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: id,
          status,
          adminNotes,
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to update application"));
        return;
      }
    }
    clearActionError();
    router.refresh();
  }

  async function handleStatusChange(
    app: VolunteerApplication,
    nextStatus: VolunteerApplicationStatus
  ) {
    if (nextStatus === app.status) return;

    if (
      nextStatus === "approved" &&
      (app.status === "pending" ||
        app.status === "needs_followup" ||
        app.status === "rejected")
    ) {
      await handleApproveApplication(app, getReviewContext(app), emailForApp(app));
      return;
    }

    if (
      nextStatus === "inactive" &&
      !window.confirm(
        `Mark ${app.full_name} as inactive? They will not be able to log in until re-approved.`
      )
    ) {
      return;
    }

    clearActionError();
    setActingId(app.id);
    const response = await fetch("/api/volunteers/update-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationId: app.id,
        status: nextStatus,
        adminNotes: actionNotes[app.id] ?? app.admin_notes ?? undefined,
      }),
    });
    const result = await response.json().catch(() => null);
    setActingId(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to update status"));
      return;
    }
    setApplicationPatches((current) => ({
      ...current,
      [app.id]: { ...current[app.id], status: nextStatus },
    }));
    clearActionError();
    router.refresh();
  }

  async function handleApproveApplication(
    app: VolunteerApplication,
    context: ApplicationReviewContext,
    email?: string
  ) {
    const roleRequest = context.pendingRoleRequests[0];
    if (roleRequest) {
      clearActionError();
      setActingId(app.id);
      const response = await fetch("/api/volunteers/role-requests/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: roleRequest.id,
          action: "approve",
          admin_notes: notesForApp(app) || null,
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to approve role expansion"));
        return;
      }
      if (result?.warning) {
        showActionError(result.warning);
      } else {
        clearActionError();
      }
      setReviewingApplicationId(null);
      router.refresh();
      return;
    }

    if (context.isRoleExpansion && context.newRoles.length > 0) {
      clearActionError();
      setActingId(app.id);
      const response = await fetch("/api/volunteers/grant-roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: app.id,
          volunteer_roles: context.newRoles,
          admin_notes: notesForApp(app) || null,
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to approve role expansion"));
        return;
      }
      clearActionError();
      setReviewingApplicationId(null);
      router.refresh();
      return;
    }

    await handleAction(app.id, "approve", undefined, email, approvalRolesForApp(app));
    setReviewingApplicationId(null);
  }

  async function handleRejectApplication(
    app: VolunteerApplication,
    context: ApplicationReviewContext
  ) {
    const roleRequest = context.pendingRoleRequests[0];
    if (roleRequest) {
      clearActionError();
      setActingId(app.id);
      const response = await fetch("/api/volunteers/role-requests/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: roleRequest.id,
          action: "reject",
          admin_notes: notesForApp(app) || null,
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to reject role expansion"));
        return;
      }
      clearActionError();
      setReviewingApplicationId(null);
      router.refresh();
      return;
    }

    if (context.isRoleExpansion && context.newRoles.length > 0) {
      clearActionError();
      setActingId(app.id);
      const response = await fetch("/api/volunteers/grant-roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: app.id,
          action: "reject",
          admin_notes: notesForApp(app) || null,
        }),
      });
      const result = await response.json().catch(() => null);
      setActingId(null);
      if (!response.ok) {
        showActionError(getApiErrorMessage(result, "Unable to reject role expansion"));
        return;
      }
      clearActionError();
      setReviewingApplicationId(null);
      router.refresh();
      return;
    }

    await handleAction(app.id, "reject", notesForApp(app));
    setReviewingApplicationId(null);
  }

  async function handleSaveManagedRoles(
    app: VolunteerApplication,
    context: ApplicationReviewContext
  ) {
    const linkedProfile = context.linkedProfile;
    if (!linkedProfile) {
      showActionError("This volunteer does not have a login profile yet.");
      return;
    }

    const requestedRoles = managedRolesForApp(app.id, context.approvedRoles);
    const currentRoles = context.approvedRoles;
    const addedRoles = requestedRoles.filter((role) => !currentRoles.includes(role));
    const removedRoles = currentRoles.filter((role) => !requestedRoles.includes(role));

    if (addedRoles.length === 0 && removedRoles.length === 0) {
      showActionError("No role changes to save.");
      return;
    }

    const additionsReady =
      addedRoles.length === 0 || additionalRolesReady(app, context, addedRoles);

    // Removals are always allowed, even when training is still pending for other roles.
    // If new roles are selected but not training-ready, save removals only and keep the
    // incomplete additions selected for later.
    const nextRoles = additionsReady
      ? requestedRoles
      : currentRoles.filter((role) => requestedRoles.includes(role));

    if (!additionsReady && removedRoles.length === 0) {
      showActionError("Complete training requirements before granting new roles.");
      return;
    }

    clearActionError();
    setActingId(app.id);

    const response = await fetch("/api/admin/profiles/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: linkedProfile.id,
        volunteer_roles: nextRoles,
      }),
    });
    const result = await response.json().catch(() => null);
    setActingId(null);

    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to update volunteer roles"));
      return;
    }

    if (additionsReady) {
      setManagedRoleEdits((current) => {
        const next = { ...current };
        delete next[app.id];
        return next;
      });
      clearActionError();
    } else {
      // Keep incomplete additions selected against the updated approved set.
      setManagedRoleEdits((current) => ({
        ...current,
        [app.id]: [...nextRoles, ...addedRoles],
      }));
      showActionError(
        "Removed role(s) saved. Complete training before the newly selected role(s) can be granted."
      );
    }

    router.refresh();
  }


  async function saveName(applicationId: string, fullName: string) {
    clearActionError();
    setSavingEmailId(applicationId);
    const response = await fetch("/api/volunteers/update-details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, fullName }),
    });
    const result = await response.json().catch(() => null);
    setSavingEmailId(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to update name"));
      return;
    }
    router.refresh();
  }

  async function saveEmail(applicationId: string, email: string) {
    clearActionError();
    setSavingEmailId(applicationId);
    const response = await fetch("/api/volunteers/update-details", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, email }),
    });
    const result = await response.json().catch(() => null);
    setSavingEmailId(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to update email"));
      return;
    }
    router.refresh();
  }

  async function updateApplicationField(
    applicationId: string,
    field: (typeof ADMIN_CHECKBOX_FIELDS)[number]["key"],
    value: boolean,
    context?: ApplicationReviewContext
  ) {
    setActionError(null);
    setUpdatingField(`${applicationId}:${field}`);

    const primaryRoleRequest = context?.pendingRoleRequests[0];
    const response = primaryRoleRequest
      ? await fetch("/api/volunteers/role-requests/update-requirements", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ request_id: primaryRoleRequest.id, field, value }),
        })
      : await fetch("/api/volunteers/update-application", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ applicationId, field, value }),
        });

    const result = await response.json().catch(() => null);
    setUpdatingField(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to update application"));
      return;
    }

    if (primaryRoleRequest) {
      setRoleRequestPatches((current) => ({
        ...current,
        [primaryRoleRequest.id]: {
          ...current[primaryRoleRequest.id],
          [field]: value,
        },
      }));
    } else {
      setApplicationPatches((current) => ({
        ...current,
        [applicationId]: {
          ...current[applicationId],
          [field]: value,
        },
      }));
    }
  }

  async function resetTemporaryPassword(applicationId: string, name: string) {
    if (
      !window.confirm(
        `Reset the login password for ${name} to the temporary default?\n\nThey will sign in with FeralFelines123! and be prompted to choose a new password.`
      )
    ) {
      return;
    }

    clearActionError();
    setResettingPasswordId(applicationId);
    const response = await fetch("/api/volunteers/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ application_id: applicationId }),
    });
    const result = await response.json().catch(() => null);
    setResettingPasswordId(null);

    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to reset password"));
      return;
    }

    const message =
      result?.message ??
      "Temporary password set. Share FeralFelines123! with the volunteer so they can sign in and choose a new password.";
    showActionError(message);
    router.refresh();
  }

  async function deleteApplication(id: string, name: string) {
    if (
      !window.confirm(
        `Remove ${name} from the platform? This deletes their application/login and clears them from cases, shifts, teams, appointments, and other live assignments. This cannot be undone.`
      )
    ) {
      return;
    }

    setActionError(null);
    setActingId(id);
    const response = await fetch("/api/volunteers/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId: id }),
    });
    const result = await response.json().catch(() => null);
    setActingId(null);
    if (!response.ok) {
      showActionError(getApiErrorMessage(result, "Unable to remove volunteer"));
      return;
    }
    if (reviewingApplicationId === id) setReviewingApplicationId(null);
    router.refresh();
  }

  function renderApplicationDetails(app: VolunteerApplication, context: ApplicationReviewContext) {
    const { linkedProfile, canReview, isRoleExpansion, approvedRoles } = context;
    const selectedApprovalRoles = isRoleExpansion ? context.rolesToReview : approvalRolesForApp(app);
    const rolesReady = isRoleExpansion
      ? context.rolesReady
      : approvalRolesReady(app, context, selectedApprovalRoles);
    const requirementSource = requirementSourceForApplication(app, context);
    const assigningTrapTeam = !isRoleExpansion && reviewTeamId !== "none";
    const relevantRequirementFields = requirementFieldsForReview(selectedApprovalRoles, roleCatalog, {
      assigningTrapTeam,
    });
    const selectableApprovalRoles = filterSignupRoleDescriptions(applicationRoleOptions, app.birthday);
    const trapTeamRolesSelected = hasTrapTeamMemberRoles(linkedProfile, {
      roles_requested: selectedApprovalRoles,
    });
    const trapTeamEligible = linkedProfile
      ? teamEligibleProfiles.some((entry) => entry.profile.id === linkedProfile.id)
      : canAssignVolunteerToTeam(app, { volunteer_roles: selectedApprovalRoles });
    const teamAssignReady = isRoleExpansion
      ? true
      : reviewTeamId === "none" || trapTeamEligible;
    const certificateUrl =
      context.pendingRoleRequests[0]?.tnvr_certificate_url ||
      app.tnvr_certificate_url ||
      linkedProfile?.tnvr_certificate_url ||
      null;
    const certificateUploaded =
      Boolean(requirementSource.tnvr_certificate_uploaded) || Boolean(certificateUrl);
    const showReviewActions =
      canReview || (isRoleExpansion && context.newRoles.length > 0);
    const showApprovedVolunteerManagement =
      app.status === "approved" && Boolean(linkedProfile);
    const showApplicationRoleEditor = !showApprovedVolunteerManagement;
    const managedRoles = managedRolesForApp(app.id, approvedRoles);
    const expansionRequirementFields = isRoleExpansion
      ? requirementFieldsForRoles(selectedApprovalRoles, roleCatalog)
      : relevantRequirementFields;
    const trainingManagementRoles = Array.from(
      new Set([
        ...selectedApprovalRoles,
        ...managedRoles,
        ...approvedRoles,
      ])
    ) as VolunteerRole[];
    const trainingRequirementFields = requirementFieldsForRoles(
      trainingManagementRoles,
      roleCatalog
    );
    const showTrainingManagement = true;
    const showCertificatePanel =
      rolesNeedingTnvrCert(trainingManagementRoles) ||
      Boolean(certificateUrl) ||
      trainingRequirementFields.includes("tnvr_certificate_uploaded");
    const contactValues = contactForApp(app, linkedProfile);
    const emailValue = contactValues.email;
    const emailInvalid = Boolean(getEmailValidationError(emailValue));
    const suggestedEmail = parsePrimaryEmail(emailValue);

    const approveLabel = actingId === app.id
      ? "Working..."
      : app.status === "inactive"
        ? "Re-approve"
        : rolesReady
          ? context.canApproveWithPendingTraining && !context.allRequirementsMet
            ? isRoleExpansion
              ? "Approve role expansion"
              : "Approve with pending training"
            : isRoleExpansion
              ? "Approve role expansion"
              : "Approve"
          : selectedApprovalRoles.length === 0
            ? "Select at least one role"
            : "Complete requirements first";

    const followUpLabel =
      app.status === "needs_followup"
        ? "Update follow-up"
        : app.status === "rejected"
          ? "Move to follow-up"
          : "Mark for follow-up";

    const moreDecisionItems = [
      !isRoleExpansion
        ? {
            key: "followup",
            label: followUpLabel,
            icon: <MessageCircle className="h-4 w-4" />,
            onSelect: () => void handleAction(app.id, "followup", notesForApp(app)),
          }
        : null,
      app.status !== "rejected"
        ? {
            key: "reject",
            label: isRoleExpansion ? "Reject expansion" : "Reject application",
            icon: <X className="h-4 w-4" />,
            destructive: true,
            onSelect: () => void handleRejectApplication(app, context),
          }
        : {
            key: "pending",
            label: "Move to pending",
            icon: <Pencil className="h-4 w-4" />,
            onSelect: () => void handleStatusChange(app, "pending"),
          },
    ].filter(Boolean) as {
      key: string;
      label: string;
      icon: ReactNode;
      destructive?: boolean;
      onSelect: () => void;
    }[];

    const reviewActions = showReviewActions ? (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={actingId === app.id || emailInvalid || !rolesReady || !teamAssignReady}
          onClick={() => handleApproveApplication(app, context, emailValue)}
        >
          <Check className="h-4 w-4 mr-1" />
          {approveLabel}
        </Button>
        {moreDecisionItems.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actingId === app.id}
              >
                More
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>Decision options</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {moreDecisionItems.map((item) => (
                <DropdownMenuItem
                  key={item.key}
                  disabled={actingId === app.id}
                  className={item.destructive ? "text-destructive focus:text-destructive" : undefined}
                  onSelect={item.onSelect}
                >
                  {item.icon}
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    ) : null;

    return (
      <div className="space-y-5">
        <ReviewSection
          title="Application status"
          description="Rejected and inactive applications can be reopened. Inactive blocks login until re-approved."
        >
          <Select
            value={app.status}
            onValueChange={(value) =>
              void handleStatusChange(app, value as VolunteerApplicationStatus)
            }
            disabled={actingId === app.id}
          >
            <SelectTrigger id={`application-status-${app.id}`} className="w-full sm:w-[240px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {APPLICATION_STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ReviewSection>

        {app.status === "rejected" && (
          <div className="rounded-md border border-destructive-border bg-destructive-muted px-4 py-3 text-sm text-destructive-muted-foreground">
            <p className="font-medium">Rejected application</p>
            <p className="mt-1">
              This is not a dead end. Use the status menu, Approve, or More to reopen as pending,
              move to follow-up, or re-approve.
            </p>
          </div>
        )}

        {app.status === "inactive" && (
          <div className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
            <p className="font-medium">Inactive volunteer</p>
            <p className="mt-1">Login is blocked until you re-approve this volunteer.</p>
          </div>
        )}

        {app.status === "approved" && context.hasPendingTraining && (
          <div className="rounded-md border border-warning-border bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground">
            <p className="font-medium">Training still pending</p>
            <p className="mt-1">
              This volunteer is approved and in the system. Check off training items in Training &
              requirements as you verify them.
            </p>
          </div>
        )}

        {isRoleExpansion && (
          <div className="rounded-md border border-warning-border bg-warning-muted px-4 py-3 text-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-muted-foreground" />
              <div className="space-y-2">
                <p className="font-semibold text-warning-muted-foreground">Additional volunteer roles requested</p>
                <p className="text-warning-muted-foreground">
                  {app.full_name} already has access as:{" "}
                  <span className="font-medium">{approvedRoles.map(roleLabel).join(", ")}</span>.
                  They are requesting new roles that require separate training verification.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {context.rolesToReview.map((role) => {
                    const missing = context.missingByRole[role] ?? [];
                    return (
                      <div
                        key={role}
                        className={cn(
                          "rounded-md border px-3 py-2",
                          missing.length === 0
                            ? "border-success-border bg-success-muted"
                            : "border-warning-border bg-white"
                        )}
                      >
                        <p className="font-medium text-foreground">{roleLabel(role)}</p>
                        {missing.length === 0 ? (
                          <p className="text-muted-foreground">Requirements complete</p>
                        ) : (
                          <p className="text-warning-muted-foreground">
                            Still need: {missing.map(requirementLabel).join(", ")}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {context.pendingRoleRequests.length > 0 ? (
                  <p className="text-xs text-warning-muted-foreground">
                    Trap-specific requirements (shadow, TNVR certificate) are tracked per role
                    request — check them off under Training & requirements after verification.
                  </p>
                ) : (
                  <p className="text-xs text-warning-muted-foreground">
                    No open role request record was found. You can still approve the pending roles
                    listed above once requirements are verified.
                  </p>
                )}
                {reviewActions && (
                  <div className="border-t border-warning-border pt-3">{reviewActions}</div>
                )}
              </div>
            </div>
          </div>
        )}

        <ReviewSection title="Application background">
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div className="space-y-0.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Experience
              </p>
              <p className="whitespace-pre-wrap">{app.prior_experience?.trim() || "—"}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                How heard
              </p>
              <p>{app.how_heard?.trim() || "—"}</p>
            </div>
          </div>
          {linkedProfile && linkedProfile.email.toLowerCase() !== app.email.toLowerCase() && (
            <div className="rounded-md border border-warning-border bg-warning-muted px-3 py-2 text-sm text-warning-muted-foreground">
              Linked login profile uses <strong>{linkedProfile.email}</strong>. Saving contact
              details below updates both records when possible.
            </div>
          )}
        </ReviewSection>

        <ReviewCollapsibleSection
          title="Contact & address"
          description="Update contact info, birthday, and address. Save changes when done."
          defaultOpen={false}
        >
          <VolunteerContactFieldsForm
            values={contactValues}
            onChange={(values) =>
              setContactEdits((current) => ({ ...current, [app.id]: values }))
            }
            idPrefix={`review-contact-${app.id}`}
            showBirthday
          />
          {emailInvalid && (
            <p className="flex flex-wrap items-center gap-1 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Enter a valid email address before approving.
                {suggestedEmail && emailValue.trim().toLowerCase() !== suggestedEmail && (
                  <> Suggested: {suggestedEmail}</>
                )}
              </span>
            </p>
          )}
        </ReviewCollapsibleSection>

        <ReviewSection
          title="Trap team"
          description={
            !trapTeamRolesSelected
              ? "Select a trap-team role under Volunteer interests to enable team assignment."
              : linkedProfile && !trapTeamEligible && trapTeamRolesSelected
                ? "Team assignment unlocks after application approval and required training."
                : "Assign a geographic trap team when this volunteer works field cases."
          }
        >
          <Select
            value={reviewTeamId}
            onValueChange={setReviewTeamId}
            disabled={!trapTeamRolesSelected || !trapTeamEligible}
          >
            <SelectTrigger className="w-full sm:w-[240px]">
              <SelectValue placeholder="Trap team" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No team</SelectItem>
              {sortTrapTeams(teams).map((team) => (
                <SelectItem key={team.id} value={team.id}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!linkedProfile && (
            <p className="text-xs text-muted-foreground">
              Prefills from home ZIP when a trap team covers that area. Change or clear before
              approving if needed.
            </p>
          )}
          {linkedProfile && !linkedProfile.team_id && reviewTeamId !== "none" && (
            <p className="text-xs text-muted-foreground">
              Suggested from home ZIP. Save changes to assign them to this team.
            </p>
          )}
        </ReviewSection>

        {showApprovedVolunteerManagement && (
          <ReviewCollapsibleSection
            title="Volunteer interests"
            description="Uncheck a role to remove it anytime — including when training is still pending. New roles still need training verified below before they can be granted."
            defaultOpen={false}
          >
            {(() => {
              const managedRoles = managedRolesForApp(app.id, approvedRoles);
              const managedEntries = filterSignupRoleDescriptions(
                applicationRoleOptions,
                app.birthday
              );
              const addedRoles = managedRoles.filter((role) => !approvedRoles.includes(role));
              const removedRoles = approvedRoles.filter((role) => !managedRoles.includes(role));
              const rolesDirty = addedRoles.length > 0 || removedRoles.length > 0;
              const additionsReady =
                addedRoles.length === 0 ||
                additionalRolesReady(app, context, addedRoles);
              const canSaveRemovals = removedRoles.length > 0;
              const canSaveAll = rolesDirty && (additionsReady || canSaveRemovals);

              return (
                <>
                  <VolunteerRoleCheckboxList
                    entries={managedEntries}
                    selectedRoles={managedRoles}
                    onToggle={(roleId) => toggleManagedRole(app.id, roleId, approvedRoles)}
                    idPrefix={`manage-role-${app.id}`}
                    roleCatalog={roleCatalog}
                    renderMeta={(entry, selected) => {
                      if (!selected) {
                        if (approvedRoles.includes(entry.role_id)) {
                          return (
                            <p className="text-xs text-muted-foreground">
                              Will be removed when you save
                            </p>
                          );
                        }
                        return null;
                      }
                      if (approvedRoles.includes(entry.role_id)) return null;
                      const missing = missingAdminVerifiableRequirementsForRole(
                        entry.role_id,
                        requirementSource,
                        roleCatalog
                      );
                      if (missing.length === 0) {
                        return <p className="text-xs text-success-muted-foreground">Ready to grant</p>;
                      }
                      return (
                        <p className="text-xs text-warning-muted-foreground">
                          Needs: {missing.map(requirementLabel).join(", ")}
                        </p>
                      );
                    }}
                  />

                  {rolesDirty && (
                    <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                      <Button
                        size="sm"
                        disabled={actingId === app.id || !canSaveAll}
                        onClick={() => handleSaveManagedRoles(app, context)}
                      >
                        <Check className="h-4 w-4 mr-1" />
                        {actingId === app.id
                          ? "Working..."
                          : additionsReady
                            ? "Save role changes"
                            : "Save role removals"}
                      </Button>
                      {!additionsReady && addedRoles.length > 0 && (
                        <p className="text-xs text-warning-muted-foreground">
                          {canSaveRemovals
                            ? "New roles still need training. Saving now will remove unchecked roles only."
                            : "Check off required training below before granting new roles."}
                        </p>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </ReviewCollapsibleSection>
        )}

        {showApplicationRoleEditor && !isRoleExpansion && (
          <ReviewCollapsibleSection
            title="Volunteer interests"
            description={`Select or adjust volunteer interests for this application${app.birthday ? " (filtered by age)" : ""}.`}
            defaultOpen={false}
          >
            <VolunteerRoleCheckboxList
              entries={selectableApprovalRoles}
              selectedRoles={selectedApprovalRoles}
              onToggle={(roleId) => toggleApprovalRole(app.id, roleId)}
              idPrefix={`approve-role-${app.id}`}
              roleCatalog={roleCatalog}
              renderMeta={(entry, selected) => {
                if (!selected) return null;

                const approvalMissing = missingRequirementsForApplicationApproval(
                  entry.role_id,
                  requirementSource,
                  roleCatalog
                );
                const teamMissing = missingRequirementsForRole(
                  entry.role_id,
                  requirementSource,
                  roleCatalog
                ).filter((field) => TEAM_ASSIGNMENT_REQUIREMENT_FIELDS.includes(field));

                return (
                  <>
                    {approvalMissing.length > 0 && app.imported_via_csv && canReview && (
                      <p className="text-xs text-info-muted-foreground">
                        Training pending — can approve now:{" "}
                        {approvalMissing.map(requirementLabel).join(", ")}
                      </p>
                    )}
                    {approvalMissing.length > 0 && !(app.imported_via_csv && canReview) && (
                      <p className="text-xs text-warning-muted-foreground">
                        Needs before approval: {approvalMissing.map(requirementLabel).join(", ")}
                      </p>
                    )}
                    {approvalMissing.length === 0 && (
                      <p className="text-xs text-success-muted-foreground">Requirements complete</p>
                    )}
                    {teamMissing.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Before trap team assignment: {teamMissing.map(requirementLabel).join(", ")}
                      </p>
                    )}
                  </>
                );
              }}
            />

            {canReview && rolesNeedingTnvrCert(selectedApprovalRoles) && (
              <p className="border-t pt-3 text-xs text-muted-foreground">
                TNVR field roles require certificate and shadow training before trap team
                assignment.
              </p>
            )}

            {!canReview && (
              <p className="text-xs text-muted-foreground">
                Role changes are saved with Save changes at the bottom.
              </p>
            )}
          </ReviewCollapsibleSection>
        )}

        {showTrainingManagement && (
          <ReviewCollapsibleSection
            title="Training & requirements"
            description="Volunteers normally complete liability and policy at sign-in. Admins can verify or override those here, and check off training after verification."
            defaultOpen={false}
          >
            <div className="flex flex-wrap gap-4">
              {ADMIN_CHECKBOX_FIELDS.filter(({ key }) =>
                key === "liability_waiver_signed" ||
                key === "policy_signed" ||
                trainingRequirementFields.includes(key)
              ).map(({ key, label }) => {
                const fieldKey = `${app.id}:${key}`;
                const checked = Boolean(requirementSource[key]);
                return (
                  <div key={key} className="flex items-center gap-2">
                    <Checkbox
                      id={fieldKey}
                      checked={checked}
                      disabled={updatingField === fieldKey}
                      onCheckedChange={(value) =>
                        updateApplicationField(app.id, key, value === true, context)
                      }
                    />
                    <Label htmlFor={fieldKey} className="text-sm font-normal">
                      {label}
                    </Label>
                  </div>
                );
              })}
            </div>
            {expansionRequirementFields.length === 0 && isRoleExpansion && context.rolesReady && (
              <p className="text-xs text-success-muted-foreground">
                No additional training requirements for the requested roles — ready to approve.
              </p>
            )}
            {relevantRequirementFields.length === 0 && !isRoleExpansion && (
              <p className="text-xs text-muted-foreground">
                Select volunteer interests above to see which training requirements apply.
              </p>
            )}
            {isRoleExpansion && context.pendingRoleRequests.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Check off any requirements here, then approve the role expansion above or under
                Admin notes & decision.
              </p>
            )}
            {showCertificatePanel && (
              <ApplicationCertificatePanel
                applicationId={app.id}
                certificateUrl={certificateUrl}
                certificateUploaded={certificateUploaded}
                onUpdated={(uploadedUrl) => {
                  setApplicationPatches((current) => ({
                    ...current,
                    [app.id]: {
                      ...current[app.id],
                      tnvr_certificate_uploaded: true,
                      tnvr_certificate_url: uploadedUrl,
                    },
                  }));
                }}
              />
            )}
          </ReviewCollapsibleSection>
        )}

        <ReviewCollapsibleSection
          title="Admin notes & decision"
          description={
            showReviewActions
              ? isRoleExpansion
                ? "Shared admin notes plus approve or reject for this role expansion."
                : "Shared admin notes plus approve, reject, or move this application."
              : "Shared onboarding notes for all admins."
          }
          defaultOpen
        >
          <VolunteerStaffNotes
            applicationId={app.id}
            notes={staffNotes[app.id] ?? []}
            authorName={currentUserName}
            authorEmail={currentUserEmail}
            onNotesChange={(applicationId, updater) => {
              setStaffNotes((current) => {
                const nextNotes = updater(current[applicationId] ?? []);
                return {
                  ...current,
                  [applicationId]: nextNotes,
                };
              });
            }}
          />
          {showReviewActions && !isRoleExpansion && reviewActions ? (
            <div className="border-t pt-4">{reviewActions}</div>
          ) : null}
          {actionError && reviewingApplication?.id === app.id && (
            <p
              className={`text-sm ${
                actionError.startsWith("Volunteer approved") ||
                actionError.includes("Temporary password") ||
                actionError.includes("Password reset") ||
                actionError.startsWith("Removed role")
                  ? "text-warning-muted-foreground"
                  : "text-destructive"
              }`}
              role="alert"
            >
              {actionError}
            </p>
          )}
        </ReviewCollapsibleSection>

        {app.status === "approved" && !linkedProfile && (
          <div className="rounded-md border border-warning-border bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground">
            <p className="font-medium">Login account not set up yet</p>
            <p className="mt-1">
              Save changes below to create their platform login automatically.
            </p>
          </div>
        )}

        <ReviewCollapsibleSection
          title="Account & login"
          description={
            app.status === "approved" && linkedProfile
              ? linkedProfile.must_change_password
                ? "Reset password, mark inactive, or remove this volunteer from the platform."
                : "Manage login access, mark inactive, or remove this volunteer."
              : "Remove this person from the platform if the application should not remain."
          }
          defaultOpen={false}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={actingId === app.id || resettingPasswordId === app.id}
              >
                <MoreHorizontal className="h-4 w-4" />
                Account actions
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuLabel>Account & login</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {app.status === "approved" && linkedProfile ? (
                <>
                  <DropdownMenuItem
                    disabled={resettingPasswordId === app.id || actingId === app.id}
                    onSelect={() => void resetTemporaryPassword(app.id, app.full_name)}
                  >
                    <KeyRound className="h-4 w-4" />
                    {resettingPasswordId === app.id
                      ? "Resetting…"
                      : "Reset to temporary password"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={actingId === app.id}
                    onSelect={() => {
                      if (
                        !window.confirm(
                          `Mark ${app.full_name} as inactive? They will not be able to log in until re-approved.`
                        )
                      ) {
                        return;
                      }
                      void handleAction(app.id, "inactive");
                    }}
                  >
                    <UserMinus className="h-4 w-4" />
                    Mark inactive
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem
                disabled={actingId === app.id}
                className="text-destructive focus:text-destructive"
                onSelect={() => void deleteApplication(app.id, app.full_name)}
              >
                <Trash2 className="h-4 w-4" />
                {actingId === app.id ? "Removing..." : "Remove volunteer"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <p className="text-xs text-muted-foreground">
            Remove deletes their application/login and clears live assignments. This cannot be
            undone.
          </p>
        </ReviewCollapsibleSection>
      </div>
    );
  }

  function renderApplicationSummary(app: VolunteerApplication, context: ApplicationReviewContext) {
    const { rolesToReview, isRoleExpansion, approvedRoles } = context;
    const duplicateGroup = duplicateApplicationGroups.find((group) =>
      group.applications.some((entry) => entry.id === app.id)
    );
    return (
      <>
        <div>
          <p className="font-medium">{app.full_name}</p>
          <p className="text-sm text-muted-foreground">
            {app.email} · Applied {formatDate(app.created_at)}
          </p>
        </div>
        {duplicateGroup && (
          <div className="rounded-md border border-warning-border bg-warning-muted px-3 py-2 text-sm text-warning-muted-foreground">
            <p className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Possible duplicate
            </p>
            <p className="mt-1 text-warning-muted-foreground">
              {applicationDuplicateReasonLabels(duplicateGroup.reasons)}. Matches{" "}
              {duplicateGroup.applications
                .filter((entry) => entry.id !== app.id)
                .map((entry) => entry.full_name)
                .join(", ")}
              .
            </p>
          </div>
        )}
        {isRoleExpansion && (
          <div className="rounded-md border border-warning-border bg-warning-muted px-3 py-2 text-sm text-warning-muted-foreground">
            <p className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              New roles requested — training required before approval
            </p>
            <p className="mt-1 text-warning-muted-foreground">
              Current roles: {approvedRoles.map(roleLabel).join(", ")}. New:{" "}
              {rolesToReview.map(roleLabel).join(", ")}.
              {!context.rolesReady && (
                <> Missing: {context.allMissingRequirements.map(requirementLabel).join(", ")}.</>
              )}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-1">
          {rolesToReview.map((role) => {
            const missing = context.missingByRole[role] ?? [];
            return (
              <Badge
                key={role}
                variant={missing.length === 0 ? "secondary" : "outline"}
                className={cn("text-xs", missing.length > 0 && "border-warning text-warning-muted-foreground bg-warning-muted")}
              >
                {roleLabel(role)}
                {missing.length > 0 && ` · needs ${missing.map(requirementLabel).join(", ")}`}
              </Badge>
            );
          })}
        </div>
        {isRoleExpansion && approvedRoles.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Existing access unchanged: {approvedRoles.map(roleLabel).join(", ")}
          </p>
        )}
      </>
    );
  }

  const applicationTableColumns = useMemo((): DataTableColumn<VolunteerApplication>[] => {
    return [
      {
        id: "applicant",
        label: "Applicant",
        defaultWidth: 220,
        sortValue: (app) => app.full_name,
        render: (app) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate font-medium">{app.full_name}</p>
              {duplicateApplicationIds.has(app.id) && (
                <Badge
                  variant="outline"
                  className="shrink-0 border-warning bg-warning-muted text-[10px] text-warning-muted-foreground"
                >
                  Duplicate?
                </Badge>
              )}
            </div>
            <p className="truncate text-sm text-muted-foreground">{app.email}</p>
          </div>
        ),
      },
      {
        id: "applied",
        label: "Applied",
        defaultWidth: 120,
        sortValue: (app) => new Date(app.created_at).getTime(),
        render: (app) => (
          <span className="text-sm text-muted-foreground">{formatDate(app.created_at)}</span>
        ),
      },
      {
        id: "status",
        label: "Status",
        defaultWidth: 180,
        sortValue: (app) => {
          const context = getReviewContext(app);
          return context.attentionLabel ?? app.status;
        },
        render: (app) => {
          const context = getReviewContext(app);
          const badge = applicationListBadge(app, context);
          return (
            <div className="space-y-1">
              <Badge variant="outline" className={cn("text-xs capitalize", badge.className)}>
                {badge.label}
              </Badge>
              {context.attentionDetail && (
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {context.attentionDetail}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "roles",
        label: "Roles / requirements",
        defaultWidth: 260,
        render: (app) => {
          const context = getReviewContext(app);
          return (
            <div className="flex flex-wrap gap-1">
              {context.rolesToReview.map((role) => {
                const missing = context.missingByRole[role] ?? [];
                return (
                  <Badge
                    key={role}
                    variant={missing.length === 0 ? "secondary" : "outline"}
                    className={cn(
                      "text-[11px]",
                      missing.length > 0 && "border-warning bg-warning-muted text-warning-muted-foreground"
                    )}
                  >
                    {roleLabel(role)}
                  </Badge>
                );
              })}
              {!context.rolesReady && context.allMissingRequirements.length > 0 && (
                <span className="w-full text-xs text-warning-muted-foreground">
                  Needs: {context.allMissingRequirements.map(requirementLabel).join(", ")}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "admin_notes",
        label: "Admin notes",
        defaultWidth: 240,
        defaultHidden: true,
        wrap: true,
        sortValue: (app) => latestAdminNotePreview(app, staffNotes) ?? "",
        render: (app) => {
          const note = latestAdminNotePreview(app, staffNotes);
          if (!note) {
            return <span className="text-muted-foreground">—</span>;
          }
          return <p className="line-clamp-3 whitespace-pre-wrap text-sm">{note}</p>;
        },
      },
      {
        id: "actions",
        label: "Actions",
        defaultWidth: 110,
        minWidth: 96,
        hideable: false,
        headerClassName: "text-right",
        cellClassName: "text-right",
        render: (app) => {
          const context = getReviewContext(app);
          const isEdit = usesEditOpenAction(app.status);
          return (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant={context.needsAttention && !isEdit ? "default" : "outline"}
                onClick={() => setReviewingApplicationId(app.id)}
                aria-label={isEdit ? `Edit ${app.full_name}` : `Review ${app.full_name}`}
              >
                {isEdit ? <Pencil className="h-4 w-4" /> : "Review"}
              </Button>
            </div>
          );
        },
      },
    ];
  }, [profilesByEmail, roleCatalog, roleRequests, duplicateApplicationIds, staffNotes]);

  const applicationColumnDefinitions = useMemo(
    () =>
      applicationTableColumns.map((column) => ({
        id: column.id,
        defaultWidth: column.defaultWidth,
        minWidth: column.minWidth,
        defaultHidden: column.defaultHidden,
      })),
    [applicationTableColumns]
  );

  const applicationColumnLayout = useColumnLayout(
    VOLUNTEER_APPLICATIONS_TABLE_ID,
    applicationColumnDefinitions
  );
  const showAdminNotesColumn = !applicationColumnLayout.hiddenColumnIds.includes(
    "admin_notes"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteer Applications"
        description="Review applications, approved volunteer interests, and role expansion requests"
        actions={
          <VolunteersAdminMenu contacts={filteredContacts} shownCount={filtered.length} />
        }
      />

      <VolunteerRoleRequestsPanel requests={roleRequests} />

      {actionError && (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            actionError.startsWith("Volunteer approved") ||
            actionError.includes("Temporary password") ||
            actionError.includes("Password reset") ||
            actionError.startsWith("Removed role")
              ? "border-warning-border bg-warning-muted text-warning-muted-foreground"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
          role="alert"
        >
          {actionError}
        </div>
      )}

      {hasDuplicateAlerts && (
        <div
          className="flex flex-col gap-3 rounded-md border border-warning-border bg-warning-muted px-4 py-3 text-sm text-warning-muted-foreground sm:flex-row sm:items-center sm:justify-between"
          role="status"
        >
          <div className="space-y-1">
            <p className="font-medium flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Possible duplicate volunteers detected
            </p>
            <p className="text-warning-muted-foreground">
              {duplicateApplicationGroups.length > 0 && (
                <>
                  {duplicateApplicationCount} application
                  {duplicateApplicationCount === 1 ? "" : "s"} across{" "}
                  {duplicateApplicationGroups.length} group
                  {duplicateApplicationGroups.length === 1 ? "" : "s"}
                  {duplicateApplicationGroups[0]
                    ? ` (${applicationDuplicateReasonLabels(duplicateApplicationGroups[0].reasons)}${
                        duplicateApplicationGroups.length > 1 ? ", …" : ""
                      })`
                    : ""}
                  .
                </>
              )}
              {duplicateProfileGroups.length > 0 && (
                <>
                  {duplicateApplicationGroups.length > 0 ? " " : ""}
                  {duplicateProfileGroups.length} linked account group
                  {duplicateProfileGroups.length === 1 ? "" : "s"} may need merging
                  {duplicateProfileGroups[0]
                    ? ` (${duplicateReasonLabels(duplicateProfileGroups[0].reasons)}${
                        duplicateProfileGroups.length > 1 ? ", …" : ""
                      })`
                    : ""}
                  .
                </>
              )}{" "}
              Open Review duplicates to compare fields side by side, choose which record to keep, and
              merge or remove the other.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              className="bg-warning text-warning-foreground hover:bg-warning/90"
              onClick={() => {
                setActionError(null);
                if (duplicateApplicationGroups.length > 0) {
                  setDuplicatesOpen(true);
                } else {
                  setAccountMergeOpen(true);
                }
              }}
            >
              <GitMerge className="h-4 w-4 mr-1" />
              Review duplicates
            </Button>
          </div>
        </div>
      )}

      <PageControlBar
        activeFilterCount={(filter !== "all" ? 1 : 0) + (interestFilter !== "all" ? 1 : 0)}
        search={
          <ControlSearch
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search applicants…"
            aria-label="Search applicants"
          />
        }
        filters={
          <>
            <div className="flex w-full items-center gap-1 sm:w-auto">
              <Select value={filter} onValueChange={(value) => setFilter(value as ApplicationStatusFilter)}>
                <SelectTrigger className="h-9 w-full sm:w-[240px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="needs_attention">
                    Needs attention{attentionCount > 0 ? ` (${attentionCount})` : ""}
                  </SelectItem>
                  <SelectItem value="possible_duplicates">
                    Possible duplicates
                    {duplicateApplicationCount > 0 ? ` (${duplicateApplicationCount})` : ""}
                  </SelectItem>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="needs_followup">Needs follow-up</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
              <StatusFilterInfoTip filter={filter} />
            </div>

            <Select value={interestFilter} onValueChange={setInterestFilter}>
              <SelectTrigger className="h-9 w-full sm:w-[240px]">
                <SelectValue placeholder="Volunteer interest" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All interests</SelectItem>
                <SelectItem value={TNVR_FIELD_INTEREST_FILTER}>
                  Any TNVR field role
                </SelectItem>
                {applicationRoleOptions.map((entry) => (
                  <SelectItem key={entry.role_id} value={entry.role_id}>
                    {entry.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sortKey}
              onValueChange={(value) => setSortKey(value as ApplicationSortKey)}
            >
              <SelectTrigger className="h-9 w-full sm:w-[220px]">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                {APPLICATION_SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        primaryActions={
          <VolunteerAddDialog
            roleDescriptions={roleCatalog}
            triggerVariant="default"
            onNeedsReview={(applicationId) => setPendingReviewId(applicationId)}
          />
        }
        actions={
          <>
            {currentUserId ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setActionError(null);
                  if (duplicateApplicationGroups.length > 0) {
                    setDuplicatesOpen(true);
                  } else {
                    setAccountMergeOpen(true);
                  }
                }}
              >
                <GitMerge className="h-4 w-4 mr-1" />
                Review duplicates
              </Button>
            ) : null}
            <ApplicationColumnsMenu
              columns={applicationTableColumns}
              orderedColumnIds={applicationColumnLayout.orderedColumnIds}
              hiddenColumnIds={applicationColumnLayout.hiddenColumnIds}
              setColumnHidden={applicationColumnLayout.setColumnHidden}
              showAllColumns={applicationColumnLayout.showAllColumns}
            />
            <div className="flex h-9 items-center gap-0.5 rounded-md border bg-background p-0.5">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "cards" ? "secondary" : "ghost"}
                className={cn("h-8 gap-1.5 px-2.5", viewMode === "cards" && "shadow-none")}
                onClick={() => setViewMode("cards")}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                className={cn("h-8 gap-1.5 px-2.5", viewMode === "table" && "shadow-none")}
                onClick={() => setViewMode("table")}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </Button>
            </div>
          </>
        }
        meta={<>{filtered.length} shown</>}
      />

      {filtered.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {searchQuery.trim()
            ? "No applications match your search."
            : filter === "possible_duplicates"
              ? "No possible duplicate applications right now."
            : filter === "needs_attention"
              ? "No applications need attention right now."
              : "No applications match your filters."}
        </p>
      )}

      {viewMode === "cards" && filtered.map((app) => {
        const context = getReviewContext(app);
        const isPossibleDuplicate = duplicateApplicationIds.has(app.id);
        const adminNote = showAdminNotesColumn
          ? latestAdminNotePreview(app, staffNotes)
          : null;

        return (
          <Card
            key={app.id}
            className={cn(
              context.isRoleExpansion && !context.rolesReady && "border-warning-border shadow-sm",
              isPossibleDuplicate && "border-warning-border shadow-sm",
              context.needsAttention && !context.isRoleExpansion && !isPossibleDuplicate && "border-primary/20"
            )}
          >
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  {renderApplicationSummary(app, context)}
                  {showAdminNotesColumn ? (
                    <div className="rounded-md border bg-muted/30 px-3 py-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Admin notes
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                        {adminNote ?? "—"}
                      </p>
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  {(() => {
                    const badge = applicationListBadge(app, context);
                    const isEdit = usesEditOpenAction(app.status);
                    return (
                      <>
                        {isPossibleDuplicate && (
                          <Badge
                            variant="outline"
                            className="border-warning bg-warning-muted text-warning-muted-foreground"
                          >
                            Duplicate?
                          </Badge>
                        )}
                        <Badge variant="outline" className={cn(badge.className)}>
                          {badge.label}
                        </Badge>
                        {context.isRoleExpansion && context.newRoles.length > 0 ? (
                          <div className="flex flex-col gap-2 items-end">
                            <Button
                              type="button"
                              size="sm"
                              disabled={actingId === app.id || !context.rolesReady}
                              onClick={() =>
                                handleApproveApplication(app, context, emailForApp(app))
                              }
                            >
                              <Check className="h-4 w-4 mr-1" />
                              {actingId === app.id
                                ? "Working..."
                                : context.rolesReady
                                  ? "Approve roles"
                                  : "Complete requirements"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setReviewingApplicationId(app.id)}
                              aria-label={
                                isEdit ? `Edit ${app.full_name}` : `Review ${app.full_name}`
                              }
                            >
                              {isEdit ? <Pencil className="h-4 w-4" /> : "Details"}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant={context.needsAttention && !isEdit ? "default" : "outline"}
                            onClick={() => setReviewingApplicationId(app.id)}
                            aria-label={
                              isEdit ? `Edit ${app.full_name}` : `Review ${app.full_name}`
                            }
                          >
                            {isEdit ? <Pencil className="h-4 w-4" /> : "Review"}
                          </Button>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            </CardHeader>
          </Card>
        );
      })}

      {viewMode === "table" && filtered.length > 0 && (
        <DataTable
          key={`volunteer-applications-${sortKey}`}
          tableId={VOLUNTEER_APPLICATIONS_TABLE_ID}
          columns={applicationTableColumns}
          rows={filtered}
          getRowKey={(app) => app.id}
          enableSearch={false}
          enableColumnVisibility={false}
          columnLayout={applicationColumnLayout}
          defaultSort={
            sortKey === "applied_asc"
              ? { columnId: "applied", direction: "asc" }
              : sortKey === "name_asc"
                ? { columnId: "applicant", direction: "asc" }
                : sortKey === "applied_desc"
                  ? { columnId: "applied", direction: "desc" }
                  : undefined
          }
          getRowClassName={(app) => {
            const context = getReviewContext(app);
            if (duplicateApplicationIds.has(app.id)) return "bg-warning-muted/60";
            return context.isRoleExpansion && !context.rolesReady ? "bg-warning-muted/60" : undefined;
          }}
          emptyMessage="No applications match your filters."
        />
      )}

      <Dialog
        open={reviewingApplicationId != null}
        onOpenChange={(open) => {
          if (!open) closeReviewDialog();
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {reviewingApplication && reviewingContext && (
            <>
              <DialogHeader>
                <DialogTitle>{reviewingApplication.full_name}</DialogTitle>
                <DialogDescription>
                  {usesEditOpenAction(reviewingApplication.status) ? "Edit" : "Review"} ·{" "}
                  {reviewingApplication.email} · Applied{" "}
                  {formatDate(reviewingApplication.created_at)}
                </DialogDescription>
              </DialogHeader>
              {renderApplicationDetails(reviewingApplication, reviewingContext)}
              <DialogFooter className="gap-2 border-t pt-4 sm:justify-between">
                <p className="text-xs text-muted-foreground text-left mr-auto">
                  {reviewingApplication.status === "approved" && !reviewingContext.linkedProfile
                    ? "Save will also create their login account."
                    : "Training checkboxes save immediately when toggled."}
                </p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={closeReviewDialog}>
                    Close
                  </Button>
                  <Button
                    type="button"
                    disabled={savingEmailId === reviewingApplication.id}
                    onClick={() => saveVolunteerChanges(reviewingApplication, reviewingContext)}
                  >
                    {savingEmailId === reviewingApplication.id ? "Saving…" : "Save changes"}
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {currentUserId ? (
        <>
          <VolunteerDuplicatesDialog
            open={duplicatesOpen}
            onOpenChange={setDuplicatesOpen}
            groups={duplicateApplicationGroups}
            profilesByEmail={profilesByEmail}
            roleCatalog={roleCatalog}
            currentUserId={currentUserId}
            onError={setActionError}
            onDismissed={({ applicationIds, linkedProfileIds = [] }) => {
              setLocalDismissedApplicationKeys((current) =>
                Array.from(new Set([...current, ...duplicatePairKeysForIds(applicationIds)]))
              );
              if (linkedProfileIds.length >= 2) {
                setLocalDismissedProfileKeys((current) =>
                  Array.from(new Set([...current, ...duplicatePairKeysForIds(linkedProfileIds)]))
                );
              }
            }}
          />
          <AdminDuplicateAccountsDialog
            open={accountMergeOpen}
            onOpenChange={setAccountMergeOpen}
            currentUserId={currentUserId}
            onError={setActionError}
            onDismissed={({ profileIds, linkedApplicationIds = [] }) => {
              setLocalDismissedProfileKeys((current) =>
                Array.from(new Set([...current, ...duplicatePairKeysForIds(profileIds)]))
              );
              if (linkedApplicationIds.length >= 2) {
                setLocalDismissedApplicationKeys((current) =>
                  Array.from(
                    new Set([...current, ...duplicatePairKeysForIds(linkedApplicationIds)])
                  )
                );
              }
            }}
          />
        </>
      ) : null}
    </div>
  );
}
