"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreferredContactMethodIcon } from "@/components/volunteers/preferred-contact-method-icon";
import {
  PREFERRED_CONTACT_OPTIONS,
  preferredContactOption,
} from "@/lib/volunteers/preferred-contact";
import { cn } from "@/lib/utils";
import type { PreferredContactMethod, Profile } from "@/lib/types";

interface VolunteerContactPrivacyPanelProps {
  profile: Profile;
}

export function VolunteerContactPrivacyPanel({ profile }: VolunteerContactPrivacyPanelProps) {
  const router = useRouter();
  const [method, setMethod] = useState<PreferredContactMethod>(
    profile.preferred_contact_method ?? "text"
  );
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setMethod(profile.preferred_contact_method ?? "text");
    setPhone(profile.phone ?? "");
    setEmail(profile.email ?? "");
  }, [profile]);

  const option = preferredContactOption(method);
  const currentValue = method === "email" ? email : phone;
  const displayName = profile.full_name?.trim() || profile.email || "You";

  function handleContactChange(value: string) {
    if (method === "email") {
      setEmail(value);
    } else {
      setPhone(value);
    }
    setError(null);
    setSuccess(null);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = currentValue.trim();

    if (!trimmed) {
      setError(
        method === "email"
          ? "Enter an email address to save this preference."
          : "Enter a phone number to save this preference."
      );
      return;
    }

    if (method === "email" && !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    setSaving(true);
    setError(null);
    setSuccess(null);

    const response = await fetch("/api/profile/preferred-contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        preferred_contact_method: method,
        ...(method === "email" ? { email: trimmed } : { phone: trimmed }),
      }),
    });

    const result = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(result?.error ?? "Unable to update preferred contact method");
      return;
    }

    setSuccess("Your Team Directory contact preference has been updated.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Directory contact preference</CardTitle>
        <CardDescription>
          Choose the single way teammates should reach you in the Team Directory. Only your name,
          volunteer roles, trap team, ZIP code, and chosen contact method are shown — your street
          address stays private.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Preferred contact method</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PREFERRED_CONTACT_OPTIONS.map((entry) => {
                const selected = method === entry.value;
                return (
                  <button
                    key={entry.value}
                    type="button"
                    onClick={() => {
                      setMethod(entry.value);
                      setError(null);
                      setSuccess(null);
                    }}
                    aria-pressed={selected}
                    className={cn(
                      "flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      selected
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background hover:bg-muted/50"
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex h-8 w-8 items-center justify-center rounded-md",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-foreground"
                        )}
                      >
                        <PreferredContactMethodIcon method={entry.value} />
                      </span>
                      <span
                        className={cn(
                          "inline-flex h-4 w-4 items-center justify-center rounded-full border",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/40 text-transparent"
                        )}
                        aria-hidden="true"
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    </div>
                    <span className="text-sm font-semibold">{entry.label}</span>
                    <span className="text-xs text-muted-foreground">{entry.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="profile-preferred-contact-input">{option.inputLabel}</Label>
            <Input
              id="profile-preferred-contact-input"
              type={option.inputType}
              value={currentValue}
              onChange={(e) => handleContactChange(e.target.value)}
              placeholder={option.placeholder}
              required
            />
          </div>

          <div className="space-y-1.5 rounded-lg border bg-muted/40 p-3">
            <p className="text-xs font-medium text-muted-foreground">Shown in Team Directory</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold">{displayName}</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-primary break-all">
                <PreferredContactMethodIcon method={method} />
                <span>{currentValue.trim() || "Enter contact details above"}</span>
              </span>
              {profile.home_zip?.trim() && (
                <span className="text-xs text-muted-foreground">ZIP {profile.home_zip.trim()}</span>
              )}
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && <p className="text-sm text-primary">{success}</p>}

          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save preference"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
