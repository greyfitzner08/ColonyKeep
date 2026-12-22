import type {
  HelpRequestStatus,
  ShiftRequiredRole,
  ShiftSignupMode,
  ShiftType,
  UserRole,
  VolunteerRole,
} from "@/lib/types";

export const CASE_STATUSES: { value: HelpRequestStatus; label: string }[] = [
  { value: "new_intake", label: "New Intake" },
  { value: "under_review", label: "Under Review" },
  { value: "needs_more_info", label: "Needs More Info" },
  { value: "routed_to_trap_team", label: "Routed to Trap Team" },
  { value: "claimed", label: "Claimed" },
  { value: "appointment_needed", label: "Appointment Needed" },
  { value: "appointment_reserved", label: "Appointment Reserved" },
  { value: "completed", label: "Completed" },
  { value: "closed", label: "Closed" },
  { value: "inactive", label: "Inactive" },
];

export const TNVR_ROLES: VolunteerRole[] = [
  "trapper",
  "trap_loaner",
  "transporter",
  "recovery",
];

/** Volunteer roles that can join a trap team without TNVR certificate or shadow training. */
export const TRAP_TEAM_SUPPORT_ROLES: VolunteerRole[] = ["colony_support"];

export const VOLUNTEER_ROLES: { value: VolunteerRole; label: string }[] = [
  { value: "intake_representative", label: "Intake Representative" },
  { value: "trapper", label: "Trapper" },
  { value: "trap_loaner", label: "Trap Loaner" },
  { value: "transporter", label: "Transporter" },
  { value: "recovery", label: "Recovery Space Provider" },
  { value: "event_volunteer", label: "Event Volunteer" },
  { value: "grant_writing", label: "Grant Writing" },
  { value: "social_media", label: "Social Media" },
  { value: "snack_patrol", label: "Snack Patrol" },
  { value: "crafter", label: "Crafter" },
  { value: "story_writer", label: "Story Writer" },
  { value: "photographer", label: "Photographer" },
  { value: "videographer", label: "Videographer" },
  { value: "community_outreach", label: "Community Outreach" },
  { value: "colony_support", label: "Colony Support" },
  { value: "clinic_coordination", label: "Clinic Coordination" },
  { value: "adoption_specialist", label: "Adoption Specialist" },
  { value: "youth_volunteer", label: "Youth Volunteer (under 18)" },
  { value: "other", label: "Other" },
];

export const SHIFT_TYPES: { value: ShiftType; label: string }[] = [
  { value: "trapping", label: "Trapping" },
  { value: "transport", label: "Transport" },
  { value: "clinic", label: "Clinic" },
  { value: "event", label: "Event" },
  { value: "recovery", label: "Recovery" },
  { value: "admin", label: "Admin" },
  { value: "other", label: "Other" },
];

export const SHIFT_REQUIRED_ROLES: { value: ShiftRequiredRole; label: string }[] = [
  { value: "any", label: "Any volunteer" },
  { value: "tnvr_volunteer", label: "TNVR certified (trapping / transport / recovery)" },
  { value: "intake_representative", label: "Intake Representative" },
  { value: "event_volunteer", label: "Event Volunteer" },
];

export const SHIFT_SIGNUP_MODES: {
  value: ShiftSignupMode;
  label: string;
  hint: string;
}[] = [
  {
    value: "coverage",
    label: "Coverage (set number of spots)",
    hint: "Fill a limited number of roles. Extra people can join a waitlist.",
  },
  {
    value: "attendance",
    label: "Attendance (who’s coming)",
    hint: "Open RSVP — track who’s attending or can’t make it. No spot limit.",
  },
];

export const MEDICAL_KEYWORDS = [
  "injured",
  "injury",
  "sick",
  "ill",
  "bleeding",
  "wound",
  "limping",
  "emaciated",
  "dying",
  "dying",
  "emergency",
  "urgent",
  "infected",
  "abscess",
  "respiratory",
  "eye infection",
  "mange",
  "paralyzed",
];

/** Shown on the public colony intake form (implied consent, not a checkbox). */
export const INTAKE_COMMUNICATIONS_NOTICE =
  "By submitting a request for help, you agree to receive occasional communications from Friends of Feral Felines via email.";

export const LIABILITY_WAIVER_URL =
  "https://zealous-sherbet-f24.notion.site/Liability-Agreement-389a52ca229f80cfb2b3d8435a4a0990";
export const POLICY_URL =
  "https://zealous-sherbet-f24.notion.site/Core-Policies-389a52ca229f8038ba0af1a38d2113df";

export const ROLE_PERMISSIONS: Record<
  UserRole,
  { routes: string[]; label: string }
> = {
  admin: {
    label: "Administrator",
    routes: [
      "/",
      "/trap-queue",
      "/clinics",
      "/hotspots",
      "/volunteers",
      "/shift-board",
      "/team-feed",
      "/my-impact",
      "/reports",
      "/admin",
      "/clinic-events",
      "/resources",
    ],
  },
  tnvr_team: {
    label: "TNVR Team",
    routes: [
      "/",
      "/case",
      "/trap-queue",
      "/clinics",
      "/hotspots",
      "/shift-board",
      "/team-feed",
      "/my-impact",
      "/resources",
      "/equipment",
    ],
  },
  volunteer: {
    label: "Volunteer",
    routes: [
      "/",
      "/shift-board",
      "/team-feed",
      "/my-impact",
      "/resources",
    ],
  },
};

export function isKnownUserRole(role: string | null | undefined): role is UserRole {
  const normalized = role?.trim();
  return normalized != null && normalized in ROLE_PERMISSIONS;
}

export function getRolePermissions(role: string | null | undefined) {
  const normalized = role?.trim();
  return isKnownUserRole(normalized) ? ROLE_PERMISSIONS[normalized] : null;
}

export const STATUS_COLORS: Record<HelpRequestStatus, string> = {
  new_intake: "bg-info-muted text-info-muted-foreground",
  under_review: "bg-warning-muted text-warning-muted-foreground",
  needs_more_info: "bg-warning-muted text-warning-muted-foreground",
  routed_to_trap_team: "bg-highlight-muted text-highlight-muted-foreground",
  claimed: "bg-highlight-muted text-highlight-muted-foreground",
  appointment_needed: "bg-highlight-muted text-highlight-muted-foreground",
  appointment_reserved: "bg-info-muted text-info-muted-foreground",
  cat_trapped: "bg-info-muted text-info-muted-foreground",
  transported: "bg-info-muted text-info-muted-foreground",
  checked_in: "bg-info-muted text-info-muted-foreground",
  completed: "bg-success-muted text-success-muted-foreground",
  closed: "bg-muted text-muted-foreground",
  inactive: "bg-muted text-muted-foreground",
};

export const APPOINTMENT_STATUS_COLORS: Record<string, string> = {
  available: "bg-success-muted text-success-muted-foreground",
  reserved: "bg-warning-muted text-warning-muted-foreground",
  confirmed_transport: "bg-info-muted text-info-muted-foreground",
  checked_in: "bg-highlight-muted text-highlight-muted-foreground",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-destructive-muted text-destructive-muted-foreground",
};
