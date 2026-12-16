"use client";

import { useState } from "react";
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
  validatePreferredContactDetails,
} from "@/lib/volunteers/preferred-contact";
import { isValidEmail } from "@/lib/email-utils";
import { formatPhoneNumber, isValidPhoneNumber } from "@/lib/phone";
import type { PreferredContactMethod, Profile } from "@/lib/types";

interface PreferredContactGateProps {
  profile: Profile;
  teamName: string | null;
}

export function PreferredContactGate({ profile, teamName }: PreferredContactGateProps) {
  const router = useRouter();
  const [selectedMethods, setSelectedMethods] = useState<PreferredContactMethod[]>(["text"]);
  const [primaryMethod, setPrimaryMethod] = useState<PreferredContactMethod | null>("text");
  const [phone, setPhone] = useState(formatPhoneNumber(profile.phone));
  const [email, setEmail] = useState(profile.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const metaParts = [teamName, profile.home_zip?.trim() || null].filter(Boolean);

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
      setError(result?.error ?? "Unable to save preferred contact method");
      return;
    }

    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-background/95 p-4">
      <Card className="w-full max-w-lg my-auto">
        <CardHeader className="space-y-2">
          <div>
            <Badge variant="secondary" className="bg-primary/10 text-primary">
              Settings updated
            </Badge>
          </div>
          <CardTitle>Choose how teammates can reach you</CardTitle>
          <CardDescription>
            We removed volunteer home pins from the Hotspots Map and updated Team Directory privacy.
            Select one or more ways teammates can contact you, pick a primary method, and confirm
            your details below.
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
              }}
            />

            {needsPhone && (
              <div className="space-y-2">
                <Label htmlFor="preferred-contact-gate-phone">
                  {phoneInputLabelForMethods(selectedMethods)}
                  <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="preferred-contact-gate-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error) setError(null);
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
                <Label htmlFor="preferred-contact-gate-email">
                  Email address
                  <span className="ml-0.5 text-destructive" aria-hidden="true">*</span>
                </Label>
                <Input
                  id="preferred-contact-gate-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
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

            <p className="text-xs text-muted-foreground">
              Only your selected contact method(s), trap team, and ZIP code appear in the Team
              Directory. Your street address stays private.
            </p>

            <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Shown in Team Directory</p>
              <div className="space-y-1.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{displayName}</span>
                  {metaParts.length > 0 && (
                    <span className="text-xs text-muted-foreground">{metaParts.join(" · ")}</span>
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

            <Button type="submit" className="w-full" disabled={saving || Boolean(validationError)}>
              {saving ? "Saving…" : "Save and continue"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
