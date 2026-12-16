"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

interface PreferredContactGateProps {
  profile: Profile;
  teamName: string | null;
}

export function PreferredContactGate({ profile, teamName }: PreferredContactGateProps) {
  const router = useRouter();
  const [method, setMethod] = useState<PreferredContactMethod>("text");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const option = preferredContactOption(method);
  const currentValue = method === "email" ? email : phone;
  const displayName = profile.full_name?.trim() || profile.email || "You";
  const metaParts = [teamName, profile.home_zip?.trim() || null].filter(Boolean);

  function handleContactChange(value: string) {
    if (method === "email") {
      setEmail(value);
    } else {
      setPhone(value);
    }
    if (error) setError(null);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = currentValue.trim();

    if (!trimmed) {
      setError(
        method === "email"
          ? "Enter an email address to continue."
          : "Enter a phone number to continue."
      );
      return;
    }

    if (method === "email" && !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    setSaving(true);
    setError(null);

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
      setError(result?.error ?? "Unable to save preferred contact method");
      return;
    }

    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-background/95 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="space-y-2">
          <div>
            <Badge variant="secondary" className="bg-primary/10 text-primary">
              Settings updated
            </Badge>
          </div>
          <CardTitle>Choose how teammates can reach you</CardTitle>
          <CardDescription>
            We removed volunteer home pins from the Hotspots Map and updated Team Directory privacy.
            Select one preferred way for teammates to contact you and confirm your details below.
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
              <Label htmlFor="preferred-contact-gate-input">{option.inputLabel}</Label>
              <Input
                id="preferred-contact-gate-input"
                type={option.inputType}
                value={currentValue}
                onChange={(e) => handleContactChange(e.target.value)}
                placeholder={option.placeholder}
                required
              />
              <p className="text-xs text-muted-foreground">
                Only your chosen contact method, trap team, and ZIP code appear in the Team
                Directory. Your street address stays private.
              </p>
            </div>

            <div className="space-y-1.5 rounded-lg border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Shown in Team Directory</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-semibold">{displayName}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-primary break-all">
                  <PreferredContactMethodIcon method={method} />
                  <span>{currentValue.trim() || "Enter contact details above"}</span>
                </span>
                {metaParts.length > 0 && (
                  <span className="text-xs text-muted-foreground">{metaParts.join(" · ")}</span>
                )}
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Saving…" : "Save and continue"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
