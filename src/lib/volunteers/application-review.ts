import type { Profile, RoleDescription, VolunteerApplication, VolunteerRole, VolunteerRoleRequest } from "@/lib/types";
import { parsePrimaryEmail } from "@/lib/email-utils";
import { pendingNewRoles, requirementSourceForRoleRequest, rolesPendingApproval } from "@/lib/volunteers/role-expansion";
import { volunteerRequirementSource } from "@/lib/volunteers/requirement-source";
import {
  missingAdminVerifiableRequirementsForRole,
  missingRequirementsForApplicationApproval,
  requirementLabel,
  type RequirementField,
} from "@/lib/volunteers/role-requirements";

export type ApplicationStatusFilter =
  | "needs_attention"
  | "possible_duplicates"
  | "all"
  | "pending"
  | "approved"
  | "rejected"
  | "needs_followup"
  | "inactive";

export type ApplicationViewMode = "cards" | "table";

export type ApplicationSortKey =
  | "applied_desc"
  | "applied_asc"
  | "attention"
  | "name_asc";

export const APPLICATION_SORT_OPTIONS: { value: ApplicationSortKey; label: string }[] = [
  { value: "applied_desc", label: "Applied (newest)" },
  { value: "applied_asc", label: "Applied (oldest)" },
  { value: "attention", label: "Needs attention first" },
  { value: "name_asc", label: "Name (A–Z)" },
];

/** Short help copy for the volunteers status filter dropdown. */
export const APPLICATION_STATUS_FILTER_HELP: Record<ApplicationStatusFilter, string> = {
  needs_attention:
    "Work queue for applications that still need an admin action: pending apps, follow-ups, rejected apps that can be reopened, approved volunteers with incomplete training, and role expansions.",
  possible_duplicates:
    "Applications that look like they may already exist under another record, so you can review and merge or keep both.",
  all: "Every volunteer application, regardless of status.",
  pending: "New applications waiting for first review and approval.",
  needs_followup:
    "Applications marked for follow-up before a final approve/reject decision.",
  approved: "Applications that have already been approved.",
  inactive: "Volunteers whose login is blocked until an admin re-approves them.",
  rejected: "Applications that were rejected. They can still be reopened or re-approved.",
};

export function applicationStatusFilterHelp(
  filter: ApplicationStatusFilter
): string {
  return APPLICATION_STATUS_FILTER_HELP[filter];
}

const REVIEWABLE_STATUSES = new Set([
  "pending",
  "needs_followup",
  "inactive",
  "rejected",
]);

export function canApproveImportedVolunteerWithPendingTraining(
  application: VolunteerApplication,
  rolesToReview: VolunteerRole[]
): boolean {
  return (
    Boolean(application.imported_via_csv) &&
    REVIEWABLE_STATUSES.has(application.status) &&
    rolesToReview.length > 0
  );
}

function missingRequirementsForReview(
  application: VolunteerApplication,
  linkedProfile: Profile | undefined,
  role: VolunteerRole,
  pendingRoleRequests: VolunteerRoleRequest[],
  roleCatalog: RoleDescription[],
  isRoleExpansion: boolean
): RequirementField[] {
  const source = requirementSourceForRole(
    application,
    linkedProfile,
    role,
    pendingRoleRequests
  );
  return isRoleExpansion
    ? missingAdminVerifiableRequirementsForRole(role, source, roleCatalog)
    : missingRequirementsForApplicationApproval(role, source, roleCatalog);
}

export interface ApplicationReviewContext {
  linkedProfile: Profile | undefined;
  approvedRoles: VolunteerRole[];
  newRoles: VolunteerRole[];
  isRoleExpansion: boolean;
  rolesToReview: VolunteerRole[];
  pendingRoleRequests: VolunteerRoleRequest[];
  missingByRole: Partial<Record<VolunteerRole, RequirementField[]>>;
  allMissingRequirements: RequirementField[];
  allRequirementsMet: boolean;
  canApproveWithPendingTraining: boolean;
  hasPendingTraining: boolean;
  rolesReady: boolean;
  canReview: boolean;
  needsAttention: boolean;
  attentionLabel: string | null;
  attentionDetail: string | null;
}

export function getPendingRoleAddRequests(
  email: string,
  roleRequests: VolunteerRoleRequest[]
): VolunteerRoleRequest[] {
  return roleRequests.filter(
    (request) =>
      request.email.toLowerCase() === email.toLowerCase() &&
      request.status === "pending" &&
      (request.request_type ?? "add") === "add"
  );
}

function normalizePersonName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function findLinkedProfile(
  application: VolunteerApplication,
  profilesByEmail: Record<string, Profile>,
  profiles: Profile[] = []
): Profile | undefined {
  const primaryEmail = parsePrimaryEmail(application.email);
  if (primaryEmail) {
    const byPrimaryEmail = profilesByEmail[primaryEmail];
    if (byPrimaryEmail) return byPrimaryEmail;
  }

  const byRawEmail = profilesByEmail[application.email.toLowerCase()];
  if (byRawEmail) return byRawEmail;

  const normalizedName = normalizePersonName(application.full_name);
  if (!normalizedName || profiles.length === 0) return undefined;

  const matches = profiles.filter(
    (profile) => normalizePersonName(profile.full_name ?? "") === normalizedName
  );

  if (matches.length === 1) return matches[0];

  if (matches.length > 1 && primaryEmail) {
    const emailLocal = primaryEmail.split("@")[0];
    const byEmailHint = matches.find((profile) => {
      const profileEmail = parsePrimaryEmail(profile.email);
      return (
        profileEmail === primaryEmail ||
        profile.email.toLowerCase().startsWith(`${emailLocal}@`) ||
        profile.email.toLowerCase().includes(emailLocal)
      );
    });
    if (byEmailHint) return byEmailHint;
  }

  if (matches.length > 1 && application.phone?.trim()) {
    const normalizedPhone = application.phone.replace(/\D/g, "");
    const byPhone = matches.find(
      (profile) => profile.phone?.replace(/\D/g, "") === normalizedPhone
    );
    if (byPhone) return byPhone;
  }

  return undefined;
}

function requirementSourceForRole(
  application: VolunteerApplication,
  profile: Profile | undefined,
  role: VolunteerRole,
  pendingRoleRequests: VolunteerRoleRequest[]
): Pick<VolunteerApplication, RequirementField> {
  const request = pendingRoleRequests.find((entry) => entry.requested_roles.includes(role));
  if (request && profile) {
    return requirementSourceForRoleRequest(application, profile, request);
  }

  return volunteerRequirementSource(
    application,
    profile ?? { tnvr_certificate_uploaded: false, tnvr_certificate_url: null }
  );
}

export function getApplicationReviewContext(
  application: VolunteerApplication,
  profilesByEmail: Record<string, Profile>,
  roleRequests: VolunteerRoleRequest[] = [],
  roleCatalog: RoleDescription[] = [],
  profiles: Profile[] = []
): ApplicationReviewContext {
  const linkedProfile = findLinkedProfile(application, profilesByEmail, profiles);
  const approvedRoles = (linkedProfile?.volunteer_roles ?? []) as VolunteerRole[];
  const pendingRoleRequests = getPendingRoleAddRequests(application.email, roleRequests);
  const newRoles = rolesPendingApproval(application, approvedRoles, pendingRoleRequests);
  const isRoleExpansion =
    pendingRoleRequests.length > 0 || (approvedRoles.length > 0 && newRoles.length > 0);
  const rolesToReview = isRoleExpansion
    ? newRoles
    : (application.status === "approved" || application.status === "inactive") &&
        approvedRoles.length > 0
      ? approvedRoles
      : (application.roles_requested ?? []);

  const missingByRole: Partial<Record<VolunteerRole, RequirementField[]>> = {};
  const allMissingSet = new Set<RequirementField>();

  for (const role of rolesToReview) {
    const missingForDisplay = missingRequirementsForReview(
      application,
      linkedProfile,
      role,
      pendingRoleRequests,
      roleCatalog,
      isRoleExpansion
    );

    if (missingForDisplay.length > 0) {
      missingByRole[role] = missingForDisplay;
      for (const field of missingForDisplay) {
        allMissingSet.add(field);
      }
    }
  }

  const allRequirementsMet =
    rolesToReview.length > 0 &&
    rolesToReview.every((role) => (missingByRole[role] ?? []).length === 0);
  const canApproveWithPendingTraining = canApproveImportedVolunteerWithPendingTraining(
    application,
    rolesToReview
  );
  const rolesReady = allRequirementsMet || canApproveWithPendingTraining;
  const hasPendingTraining =
    application.status === "approved" && !allRequirementsMet && rolesToReview.length > 0;
  const canReview =
    REVIEWABLE_STATUSES.has(application.status) ||
    pendingRoleRequests.length > 0 ||
    (isRoleExpansion && newRoles.length > 0);

  let attentionLabel: string | null = null;
  let attentionDetail: string | null = null;
  let needsAttention = false;

  if (isRoleExpansion) {
    needsAttention = true;
    if (!rolesReady) {
      attentionLabel = "New role requirements";
      attentionDetail = `Additional roles need training: ${Array.from(allMissingSet)
        .map(requirementLabel)
        .join(", ")}`;
    } else if (canReview) {
      attentionLabel = "Roles ready to approve";
    } else {
      attentionLabel = "Role expansion";
    }
  } else if (application.status === "pending") {
    needsAttention = true;
    if (canApproveWithPendingTraining && !allRequirementsMet) {
      attentionLabel = "Imported — ready to approve";
      attentionDetail = `Training still pending: ${Array.from(allMissingSet)
        .map(requirementLabel)
        .join(", ")}. You can approve now and verify training afterward.`;
    } else {
      attentionLabel = rolesReady ? "Ready to approve" : "Requirements pending";
      attentionDetail = rolesReady
        ? null
        : `Still need: ${Array.from(allMissingSet).map(requirementLabel).join(", ")}`;
    }
  } else if (application.status === "needs_followup") {
    needsAttention = true;
    attentionLabel = rolesReady ? "Follow-up — ready" : "Follow-up required";
    attentionDetail = application.admin_notes?.trim() || null;
  } else if (application.status === "rejected") {
    needsAttention = true;
    attentionLabel = "Rejected";
    attentionDetail =
      application.admin_notes?.trim() ||
      "You can reopen this as pending, follow-up, inactive, or approve.";
  } else if (hasPendingTraining) {
    needsAttention = true;
    attentionLabel = "Training pending";
    attentionDetail = `Approved volunteer still needs: ${Array.from(allMissingSet)
      .map(requirementLabel)
      .join(", ")}`;
  }

  return {
    linkedProfile,
    approvedRoles,
    newRoles,
    isRoleExpansion,
    rolesToReview,
    pendingRoleRequests,
    missingByRole,
    allMissingRequirements: Array.from(allMissingSet),
    allRequirementsMet,
    canApproveWithPendingTraining,
    hasPendingTraining,
    rolesReady,
    canReview,
    needsAttention,
    attentionLabel,
    attentionDetail,
  };
}

export function applicationMatchesFilter(
  application: VolunteerApplication,
  filter: ApplicationStatusFilter,
  profilesByEmail: Record<string, Profile>,
  roleRequests: VolunteerRoleRequest[] = [],
  roleCatalog: RoleDescription[] = [],
  duplicateApplicationIds: Set<string> = new Set()
): boolean {
  if (filter === "all") return true;
  if (filter === "possible_duplicates") {
    return duplicateApplicationIds.has(application.id);
  }
  if (filter === "needs_attention") {
    return getApplicationReviewContext(
      application,
      profilesByEmail,
      roleRequests,
      roleCatalog
    ).needsAttention;
  }
  return application.status === filter;
}

export function attentionPriority(
  application: VolunteerApplication,
  profilesByEmail: Record<string, Profile>,
  roleRequests: VolunteerRoleRequest[],
  roleCatalog: RoleDescription[] = []
): number {
  const context = getApplicationReviewContext(
    application,
    profilesByEmail,
    roleRequests,
    roleCatalog
  );

  if (context.isRoleExpansion && !context.rolesReady) return 0;
  if (application.status === "pending" && !context.isRoleExpansion) return 1;
  if (context.hasPendingTraining) return 2;
  if (application.status === "needs_followup" && !context.rolesReady) return 3;
  if (context.isRoleExpansion && context.rolesReady) return 4;
  if (application.status === "needs_followup") return 5;
  if (application.status === "pending") return 6;
  if (application.status === "rejected") return 7;
  return 8;
}

function compareApplicationName(a: VolunteerApplication, b: VolunteerApplication) {
  return a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" });
}

function compareApplicationApplied(a: VolunteerApplication, b: VolunteerApplication) {
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function sortVolunteerApplications(
  applications: VolunteerApplication[],
  sortKey: ApplicationSortKey,
  profilesByEmail: Record<string, Profile>,
  roleRequests: VolunteerRoleRequest[],
  roleCatalog: RoleDescription[] = []
): VolunteerApplication[] {
  return [...applications].sort((a, b) => {
    switch (sortKey) {
      case "applied_desc":
        return compareApplicationApplied(b, a) || compareApplicationName(a, b);
      case "applied_asc":
        return compareApplicationApplied(a, b) || compareApplicationName(a, b);
      case "name_asc":
        return compareApplicationName(a, b) || compareApplicationApplied(b, a);
      case "attention":
      default: {
        const priorityDiff =
          attentionPriority(a, profilesByEmail, roleRequests, roleCatalog) -
          attentionPriority(b, profilesByEmail, roleRequests, roleCatalog);
        if (priorityDiff !== 0) return priorityDiff;
        return compareApplicationApplied(b, a) || compareApplicationName(a, b);
      }
    }
  });
}

export function countApplicationsNeedingAttention(
  applications: VolunteerApplication[],
  profilesByEmail: Record<string, Profile>,
  roleRequests: VolunteerRoleRequest[] = [],
  roleCatalog: RoleDescription[] = []
): number {
  return applications.filter((application) =>
    applicationMatchesFilter(
      application,
      "needs_attention",
      profilesByEmail,
      roleRequests,
      roleCatalog
    )
  ).length;
}

export function requirementSourceForApplication(
  application: VolunteerApplication,
  context: ApplicationReviewContext
): Pick<VolunteerApplication, RequirementField> {
  const primaryRequest = context.pendingRoleRequests[0];
  if (primaryRequest && context.linkedProfile) {
    return requirementSourceForRoleRequest(application, context.linkedProfile, primaryRequest);
  }

  return volunteerRequirementSource(
    application,
    context.linkedProfile ?? { tnvr_certificate_uploaded: false, tnvr_certificate_url: null }
  );
}
