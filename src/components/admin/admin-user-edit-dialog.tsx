"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPhoneNumber } from "@/lib/phone";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VolunteerEligibilityBadges } from "@/components/admin/volunteer-eligibility-badges";
import { ROLE_PERMISSIONS, isKnownUserRole } from "@/lib/constants";
import {
  OTHER_VOLUNTEER_ROLE,
  adminAssignableVolunteerRoles,
  volunteerRoleLabel,
} from "@/lib/volunteers/role-catalog";
import { cn } from "@/lib/utils";
import { findTrapTeamForZip } from "@/lib/cases/assign-team-by-zip";
import { sortTrapTeams } from "@/lib/trap-teams/sort-teams";
import {
  VolunteerContactFieldsForm,
  emptyVolunteerContactFormValues,
  type VolunteerContactFormValues,
} from "@/components/volunteers/volunteer-contact-fields-form";
import { isHomeAddressComplete } from "@/lib/volunteers/contact-fields";
import type {
  Profile,
  RoleDescription,
  TrapTeam,
  UserRole,
  VolunteerApplication,
  VolunteerRole,
} from "@/lib/types";

interface AdminUserEditDialogProps {
  user: Profile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teams: TrapTeam[];
  roleCatalog: RoleDescription[];
  application: VolunteerApplication | undefined;
  teamEligible: boolean;
  onError: (message: string | null) => void;
}

export function AdminUserEditDialog({
  user,
  open,
  onOpenChange,
  teams,
  roleCatalog,
  application,
  teamEligible,
  onError,
}: AdminUserEditDialogProps) {
  const router = useRouter();
  const assignableRoles = useMemo(
    () => adminAssignableVolunteerRoles(roleCatalog),
    [roleCatalog]
  );

  const [platformRole, setPlatformRole] = useState<UserRole | "none">("volunteer");
  const [contact, setContact] = useState<VolunteerContactFormValues>(emptyVolunteerContactFormValues());
  const [teamId, setTeamId] = useState<string>("none");
  const [volunteerRoles, setVolunteerRoles] = useState<VolunteerRole[]>([]);
  const [assignedOnly, setAssignedOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setPlatformRole(isKnownUserRole(user.role) ? user.role : "volunteer");
    setContact({
      full_name: user.full_name ?? "",
      email: user.email,
      phone: formatPhoneNumber(user.phone),
      birthday: user.birthday ?? "",
      home_street: user.home_street ?? "",
      home_city: user.home_city ?? "",
      home_state: user.home_state ?? "",
      home_zip: user.home_zip ?? "",
      home_county: user.home_county ?? "",
    });
    setTeamId(user.team_id ?? "none");
    // Prefer profile interests; fall back to application roles when the profile was never synced.
    const profileRoles = user.volunteer_roles ?? [];
    const applicationRoles = application?.roles_requested ?? [];
    setVolunteerRoles(profileRoles.length > 0 ? profileRoles : applicationRoles);
    setAssignedOnly(Boolean(user.trap_queue_assigned_only));
    setLocalError(null);
  }, [user, application]);

  const otherRoleActive =
    volunteerRoles.includes(OTHER_VOLUNTEER_ROLE) ||
    (user?.volunteer_roles?.includes(OTHER_VOLUNTEER_ROLE) ?? false) ||
    (application?.roles_requested?.includes(OTHER_VOLUNTEER_ROLE) ?? false);

  const suggestedTeam = useMemo(() => {
    const zip = contact.home_zip.trim() || user?.home_zip || application?.home_zip;
    return findTrapTeamForZip(zip, teams);
  }, [contact.home_zip, user?.home_zip, application?.home_zip, teams]);

  function applyPlatformRole(nextRole: UserRole | "none") {
    setPlatformRole(nextRole);
    // Promoting to TNVR Team with no team yet → prefill ZIP match (admin can still override).
    if (
      nextRole === "tnvr_team" &&
      teamId === "none" &&
      !user?.team_id &&
      suggestedTeam
    ) {
      setTeamId(suggestedTeam.id);
    }
  }

  function toggleVolunteerRole(role: VolunteerRole) {
    setVolunteerRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role]
    );
  }

  function reportError(message: string) {
    setLocalError(message);
    onError(message);
  }

  async function saveChanges() {
    if (!user) return;

    setSaving(true);
    setLocalError(null);
    onError(null);

    const payload: Record<string, unknown> = { userId: user.id };

    const nextPlatformRole = platformRole === "none" ? null : platformRole;
    const nextTeamId = teamId === "none" ? null : teamId;

    if (!contact.full_name.trim()) {
      reportError("Name is required");
      setSaving(false);
      return;
    }

    // Phone/address are optional for admin edits (imported users often lack them).
    // If any address field is started, require a complete address.
    const addressStarted = Boolean(
      contact.home_street.trim() ||
        contact.home_city.trim() ||
        contact.home_state.trim() ||
        contact.home_zip.trim() ||
        contact.home_county.trim()
    );
    if (addressStarted && !isHomeAddressComplete(contact)) {
      reportError("If you enter a home address, street, city, ZIP code, and county are all required.");
      setSaving(false);
      return;
    }

    if (contact.full_name.trim() !== (user.full_name ?? "")) payload.fullName = contact.full_name.trim();
    if (contact.email.trim() !== user.email) payload.email = contact.email.trim();
    if (contact.phone.trim() !== (user.phone ?? "")) payload.phone = contact.phone.trim() || null;
    if ((contact.birthday.trim() || null) !== (user.birthday ?? null)) {
      payload.birthday = contact.birthday.trim() || null;
    }
    if (contact.home_street.trim() !== (user.home_street ?? "")) {
      payload.home_street = contact.home_street.trim() || null;
    }
    if (contact.home_city.trim() !== (user.home_city ?? "")) {
      payload.home_city = contact.home_city.trim() || null;
    }
    if (contact.home_state.trim() !== (user.home_state ?? "")) {
      payload.home_state = contact.home_state.trim() || null;
    }
    if (contact.home_zip.trim() !== (user.home_zip ?? "")) {
      payload.home_zip = contact.home_zip.trim() || null;
    }
    if (contact.home_county.trim() !== (user.home_county ?? "")) {
      payload.home_county = contact.home_county.trim() || null;
    }

    if (nextPlatformRole !== user.role) {
      if (!nextPlatformRole) {
        reportError("Platform role is required");
        setSaving(false);
        return;
      }
      payload.role = nextPlatformRole;
    }

    // Send an explicit team when the admin changed it. If promoting to TNVR with no team
    // selected, omit teamId so the API can ZIP-auto-assign (admin override still wins when set).
    if (nextTeamId !== user.team_id) {
      payload.teamId = nextTeamId;
    }

    const nextAssignedOnly = nextPlatformRole === "tnvr_team" ? assignedOnly : false;
    if (nextAssignedOnly !== Boolean(user.trap_queue_assigned_only)) {
      payload.trapQueueAssignedOnly = nextAssignedOnly;
    }

    const preservedOther = otherRoleActive ? [OTHER_VOLUNTEER_ROLE] : [];
    const nextVolunteerRoles = [
      ...volunteerRoles.filter((role) => role !== OTHER_VOLUNTEER_ROLE),
      ...preservedOther,
    ];
    const currentRoles = user.volunteer_roles ?? [];
    const rolesChanged =
      nextVolunteerRoles.length !== currentRoles.length ||
      nextVolunteerRoles.some((role) => !currentRoles.includes(role));

    if (rolesChanged) {
      payload.volunteer_roles = nextVolunteerRoles;
    }

    const hasContactChanges = Object.keys(payload).some(
      (key) => !["userId", "role", "teamId", "volunteer_roles"].includes(key)
    );

    if (
      !payload.role &&
      payload.teamId === undefined &&
      !payload.volunteer_roles &&
      payload.trapQueueAssignedOnly === undefined &&
      !hasContactChanges
    ) {
      onOpenChange(false);
      setSaving(false);
      return;
    }

    const response = await fetch("/api/admin/profiles/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      reportError(result?.error ?? "Unable to save user changes");
      return;
    }

    onOpenChange(false);
    router.refresh();
  }

  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{user.full_name ?? user.email}</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <VolunteerEligibilityBadges application={application ?? undefined} profile={user} />

          <VolunteerContactFieldsForm
            values={contact}
            onChange={setContact}
            idPrefix={`admin-user-${user.id}`}
            showBirthday
            requirePhone={false}
            requireAddress={false}
          />

          <p className="text-xs text-muted-foreground -mt-2">
            Birthday, phone, and address can be set or corrected here. Phone and address are optional
            for admin edits. Volunteers are also prompted for birthday on first login if it is
            missing.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Platform role</Label>
              <Select
                value={platformRole}
                onValueChange={(value) => applyPlatformRole(value as UserRole | "none")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Platform role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No role</SelectItem>
                  {Object.entries(ROLE_PERMISSIONS).map(([role, { label }]) => (
                    <SelectItem key={role} value={role}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Controls app access level (admin, trap lead, volunteer, etc.).
              </p>
            </div>

            <div className="space-y-2">
              <Label>Trap team</Label>
              <Select
                value={teamId}
                onValueChange={setTeamId}
                disabled={platformRole === "none"}
              >
                <SelectTrigger>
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
              {platformRole === "tnvr_team" && teamId !== "none" && suggestedTeam?.id === teamId && (
                <p className="text-xs text-muted-foreground">
                  Prefills from home ZIP. Change the team anytime to override.
                </p>
              )}
              {platformRole === "tnvr_team" && teamId === "none" && !suggestedTeam && (
                <p className="text-xs text-warning-muted-foreground">
                  No trap team matches this home ZIP. Pick a team manually or update their address.
                </p>
              )}
              {platformRole !== "none" && platformRole !== "tnvr_team" && !teamEligible && (
                <p className="text-xs text-warning-muted-foreground">
                  Application approval or training is still incomplete. Admins can assign a team
                  here anyway.
                </p>
              )}
            </div>
          </div>

          {platformRole === "tnvr_team" ? (
            <div className="flex items-start gap-3 rounded-lg border p-3">
              <Checkbox
                id={`assigned-only-${user.id}`}
                checked={assignedOnly}
                onCheckedChange={(value) => setAssignedOnly(value === true)}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <Label htmlFor={`assigned-only-${user.id}`} className="text-sm font-medium">
                  Assigned cases only
                </Label>
                <p className="text-xs text-muted-foreground">
                  Can be assigned cases and work My Cases, but cannot browse All Cases or claim open
                  queue work. Use for helpers who should only see cases given to them.
                </p>
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <div>
              <Label>Volunteer interests</Label>
              <p className="text-xs text-muted-foreground mt-1">
                Same options as the volunteer signup form. &quot;Other&quot; can only be selected
                during signup. Liability waiver and policy are completed by the volunteer at
                sign-in, not here.
              </p>
            </div>

            {otherRoleActive && (
              <Badge variant="secondary">
                {volunteerRoleLabel(OTHER_VOLUNTEER_ROLE, roleCatalog)} (signup only)
              </Badge>
            )}

            <div className="flex flex-wrap gap-2">
              {assignableRoles.map((entry) => {
                const active = volunteerRoles.includes(entry.role_id);
                return (
                  <button
                    key={entry.role_id}
                    type="button"
                    onClick={() => toggleVolunteerRole(entry.role_id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {entry.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2">
          {localError && <p className="text-sm text-destructive">{localError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={saveChanges} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
