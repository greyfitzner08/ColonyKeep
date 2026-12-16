"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreferredContactMethodIcon } from "@/components/volunteers/preferred-contact-method-icon";
import { PreferredContactSelector } from "@/components/volunteers/preferred-contact-selector";
import {
  methodsRequireEmail,
  methodsRequirePhone,
  phoneInputLabelForMethods,
  resolvePreferredContactSelection,
  validatePreferredContactDetails,
} from "@/lib/volunteers/preferred-contact";
import { isValidEmail } from "@/lib/email-utils";
import { formatPhoneNumber, isValidPhoneNumber } from "@/lib/phone";
import type { PreferredContactMethod, Profile } from "@/lib/types";

interface VolunteerContactPrivacyPanelProps {
  profile: Profile;
}

export function VolunteerContactPrivacyPanel({ profile }: VolunteerContactPrivacyPanelProps) {
  const router = useRouter();
  const initialSelection = resolvePreferredContactSelection(profile);
  const [selectedMethods, setSelectedMethods] = useState<PreferredContactMethod[]>(
    initialSelection.methods.length > 0 ? initialSelection.methods : ["text"]
  );
  const [primaryMethod, setPrimaryMethod] = useState<PreferredContactMethod | null>(
    initialSelection.primary ?? "text"
  );
  const [phone, setPhone] = useState(formatPhoneNumber(profile.phone));
  const [email, setEmail] = useState(profile.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const resolved = resolvePreferredContactSelection(profile);
    setSelectedMethods(resolved.methods.length > 0 ? resolved.methods : ["text"]);
    setPrimaryMethod(resolved.primary ?? "text");
    setPhone(formatPhoneNumber(profile.phone));
    setEmail(profile.email ?? "");
  }, [profile]);

  const needsPhone = methodsRequirePhone(selectedMethods);
  const needsEmail = methodsRequireEmail(selectedMethods);
  const orderedMethods = primaryMethod
    ? [primaryMethod, ...selectedMethods.filter((method) => method !== primaryMethod)]
    : selectedMethods;
  const phoneInvalid = needsPhone && !isValidPhoneNumber(phone);
  const emailInvalid = needsEmail && !isValidEmail(email);
  const validationError = validatePreferredContactDetails({
    methods: orderedMethods,
    primary: primaryMethod,
    phone,
    email,
  });
  const displayName = profile.full_name?.trim() || profile.email || "You";

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();

    if (validationError) {
      setError(validationError);
      return;
    }

    const formattedPhone = formatPhoneNumber(phone);
    const trimmedEmail = email.trim();

    setSaving(true);
    setError(null);
    setSuccess(null);

    const response = await fetch("/api/profile/preferred-contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        preferred_contact_method: primaryMethod,
        preferred_contact_methods: orderedMethods,
        ...(needsPhone ? { phone: formattedPhone } : {}),
        ...(needsEmail ? { email: trimmedEmail } : {}),
      }),
    });

    const result = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(result?.error ?? "Unable to update preferred contact methods");
      return;
    }

    setSuccess("Your Team Directory contact preferences have been updated.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Directory contact preferences</CardTitle>
        <CardDescription>
          Choose one or more ways teammates can reach you in the Team Directory and mark one as your
          primary method. Only your name, volunteer roles, trap team, ZIP code, and selected contact
          method(s) are shown — your street address stays private.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <PreferredContactSelector
            selectedMethods={selectedMethods}
            primaryMethod={primaryMethod}
            onChange={({ methods, primary }) => {
              setSelectedMethods(methods);
              setPrimaryMethod(primary);
              setError(null);
              setSuccess(null);
            }}
          />

          {needsPhone && (
            <div className="space-y-2">
              <Label htmlFor="profile-preferred-contact-phone">
                {phoneInputLabelForMethods(selectedMethods)}
                <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
              </Label>
              <Input
                id="profile-preferred-contact-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setError(null);
                  setSuccess(null);
                }}
                onBlur={() => setPhone((prev) => formatPhoneNumber(prev))}
                placeholder="(919) 555-0148"
                aria-invalid={phoneInvalid}
                required
              />
              {phoneInvalid && (
                <p className="text-xs text-destructive">
                  Enter a valid 10-digit phone number (including area code).
                </p>
              )}
            </div>
          )}

          {needsEmail && (
            <div className="space-y-2">
              <Label htmlFor="profile-preferred-contact-email">
                Email address
                <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
              </Label>
              <Input
                id="profile-preferred-contact-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                  setSuccess(null);
                }}
                placeholder="name@example.org"
                aria-invalid={emailInvalid}
                required
              />
              {emailInvalid && (
                <p className="text-xs text-destructive">
                  Enter a valid email address.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            <p className="text-xs font-medium text-muted-foreground">Shown in Team Directory</p>
            <div className="space-y-1.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{displayName}</span>
                {profile.home_zip?.trim() && (
                  <span className="text-xs text-muted-foreground">ZIP {profile.home_zip.trim()}</span>
                )}
              </div>
              {orderedMethods.length === 0 ? (
                <p className="text-xs text-muted-foreground">Select at least one method above</p>
              ) : (
                <div className="space-y-1">
                  {orderedMethods.map((method) => {
                    const val =
                      method === "email" ? email.trim() : formatPhoneNumber(phone);
                    const isPrimary = method === primaryMethod;
                    return (
                      <div
                        key={method}
                        className="flex flex-wrap items-center gap-1.5 font-medium text-primary break-all"
                      >
                        <PreferredContactMethodIcon method={method} />
                        <span>{val || "Enter contact details above"}</span>
                        {orderedMethods.length > 1 && isPrimary && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-medium">
                            Primary
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && <p className="text-sm text-primary">{success}</p>}

          <Button type="submit" disabled={saving || Boolean(validationError)}>
            {saving ? "Saving…" : "Save preferences"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
