import { formatPhoneNumber } from "@/lib/phone";
import {
  preferredContactHref,
  preferredContactLabel,
  resolvePreferredContactSelection,
} from "@/lib/volunteers/preferred-contact";
import type {
  EquipmentVolunteerOption,
  PreferredContactMethod,
  VolunteerRole,
} from "@/lib/types";

/** People who can keep trap equipment in inventory: TNVR Team or Administrator. */
export function isTnvrVolunteerProfile(profile: {
  role?: string | null;
  volunteer_roles?: VolunteerRole[] | null;
}): boolean {
  return profile.role === "tnvr_team" || profile.role === "admin";
}

export function buildVolunteerOptions(
  profiles: Array<{
    id: string;
    email: string;
    full_name: string | null;
    volunteer_roles?: VolunteerRole[] | null;
    team_id?: string | null;
    role?: string | null;
    preferred_contact_method?: string | null;
    preferred_contact_methods?: string[] | null;
  }>,
  phonesByEmail: Map<string, string>,
  teamId?: string | null
): EquipmentVolunteerOption[] {
  return profiles
    .filter((profile) => {
      if (!isTnvrVolunteerProfile(profile)) return false;
      // Admins are org-wide holders; they may not be on a trap team.
      if (teamId && profile.role !== "admin" && profile.team_id !== teamId) return false;
      return true;
    })
    .map((profile) => {
      const { primary } = resolvePreferredContactSelection(profile);
      return {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        phone: phonesByEmail.get(profile.email.toLowerCase()) ?? null,
        preferred_contact_method: primary,
        volunteer_roles: profile.volunteer_roles ?? [],
        team_id: profile.team_id ?? null,
      };
    })
    .sort((a, b) =>
      (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email, undefined, {
        sensitivity: "base",
      })
    );
}

export function volunteerDisplayName(volunteer: EquipmentVolunteerOption | null | undefined): string {
  if (!volunteer) return "—";
  return volunteer.full_name?.trim() || volunteer.email;
}

export interface VolunteerPrimaryContact {
  method: PreferredContactMethod;
  displayValue: string;
  href: string;
  label: string;
}

export function volunteerPrimaryContact(
  volunteer: EquipmentVolunteerOption | null | undefined
): VolunteerPrimaryContact | null {
  if (!volunteer?.preferred_contact_method) return null;

  const method = volunteer.preferred_contact_method;
  const rawValue = method === "email" ? volunteer.email?.trim() : volunteer.phone?.trim();
  if (!rawValue) return null;

  return {
    method,
    displayValue: method === "email" ? rawValue : formatPhoneNumber(rawValue),
    href: preferredContactHref(method, rawValue),
    label: preferredContactLabel(method),
  };
}
