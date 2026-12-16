"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  HandHeart,
  User,
} from "lucide-react";
import { BrandMark } from "@/components/branding/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { TNVR_ROLES, LIABILITY_WAIVER_URL, POLICY_URL } from "@/lib/constants";
import {
  filterSignupRolesForAge,
  isRoleAllowedOnSignup,
  isMinorVolunteer,
  MINOR_SIGNUP_VOLUNTEER_ROLES,
} from "@/lib/volunteers/age-eligibility";
import {
  resolveVolunteerRoleCatalog,
  signupVolunteerRoleOptions,
  filterSignupRoleDescriptions,
  volunteerRoleLabel,
} from "@/lib/volunteers/role-catalog";
import { isHomeAddressComplete, formatHomeAddress } from "@/lib/volunteers/contact-fields";
import {
  VolunteerContactFieldsForm,
  type VolunteerContactFormValues,
} from "@/components/volunteers/volunteer-contact-fields-form";
import { PreferredContactMethodIcon } from "@/components/volunteers/preferred-contact-method-icon";
import {
  PREFERRED_CONTACT_OPTIONS,
  preferredContactLabel,
} from "@/lib/volunteers/preferred-contact";
import { cn } from "@/lib/utils";
import { sanitizeIntakeAboutHtml } from "@/lib/intake-about-html";
import {
  matchingVolunteerSignupSteps,
  type VolunteerSignupStep,
} from "@/lib/volunteers/signup-steps";
import type { PreferredContactMethod, Profile, RoleDescription, VolunteerRole } from "@/lib/types";

type StepCategory = "personal" | "roles" | "content" | "requirements" | "review";

type WizardStep =
  | {
      id: "about" | "roles" | "background" | "requirements" | "review";
      label: string;
      category: Exclude<StepCategory, "content">;
      description: string;
      content?: undefined;
    }
  | {
      id: string;
      label: string;
      category: "content";
      description: string;
      content: VolunteerSignupStep;
    };

const BASE_BEFORE: WizardStep[] = [
  {
    id: "about",
    label: "About You",
    category: "personal",
    description: "Your name, contact info, home address, and birthday",
  },
  {
    id: "roles",
    label: "Roles",
    category: "roles",
    description: "How you would like to help the team",
  },
];

const BASE_AFTER: WizardStep[] = [
  {
    id: "background",
    label: "Background",
    category: "personal",
    description: "Your experience and what drew you to TNVR",
  },
  {
    id: "requirements",
    label: "Requirements",
    category: "requirements",
    description: "Waivers and any role-specific documents",
  },
  {
    id: "review",
    label: "Review",
    category: "review",
    description: "Confirm your application before submitting",
  },
];

function FormSectionBanner({
  variant,
  title,
  description,
}: {
  variant: Exclude<StepCategory, "review" | "content">;
  title: string;
  description: string;
}) {
  const styles =
    variant === "personal"
      ? "border-info-border bg-info-muted text-info-muted-foreground"
      : variant === "roles"
        ? "border-highlight-border bg-highlight-muted text-highlight-muted-foreground"
        : "border-border bg-muted text-foreground";

  const Icon = variant === "personal" ? User : variant === "roles" ? HandHeart : ClipboardCheck;

  return (
    <div className={`rounded-lg border px-4 py-3 ${styles}`}>
      <div className="flex items-start gap-3">
        <Icon className="h-5 w-5 mt-0.5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-sm opacity-80 mt-0.5">{description}</p>
        </div>
      </div>
    </div>
  );
}

function stepPillClass(category: StepCategory, index: number, currentStep: number) {
  if (index === currentStep) {
    if (category === "roles") return "bg-highlight text-highlight-foreground border-highlight";
    if (category === "personal") return "bg-info text-info-foreground border-info";
    if (category === "content") return "bg-warning text-warning-foreground border-warning";
    if (category === "requirements") return "bg-foreground text-background border-border";
    return "bg-primary text-primary-foreground border-primary";
  }
  if (index < currentStep) {
    if (category === "roles") return "bg-highlight-muted text-highlight-muted-foreground border-highlight-border";
    if (category === "personal") return "bg-info-muted text-info-muted-foreground border-info-border";
    if (category === "content") return "bg-warning-muted text-warning-muted-foreground border-warning-border";
    if (category === "requirements") return "bg-muted text-foreground border-border";
    return "bg-primary/20 text-primary border-primary/20";
  }
  return "bg-muted text-muted-foreground border-transparent";
}

export interface VolunteerSignupWizardProps {
  variant: "page" | "gate";
  signupRoleCatalog?: RoleDescription[];
  signupSteps?: VolunteerSignupStep[];
  profile?: Pick<
    Profile,
    | "id"
    | "full_name"
    | "email"
    | "birthday"
    | "phone"
    | "volunteer_roles"
    | "home_street"
    | "home_city"
    | "home_state"
    | "home_zip"
    | "home_county"
    | "preferred_contact_method"
  >;
  onSubmitted?: () => void;
}

export function VolunteerSignupWizard({
  variant,
  signupRoleCatalog,
  signupSteps = [],
  profile,
  onSubmitted,
}: VolunteerSignupWizardProps) {
  const [stepId, setStepId] = useState<string>("about");
  const [roleDescriptions, setRoleDescriptions] = useState<RoleDescription[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [liabilityOpened, setLiabilityOpened] = useState(false);
  const [policyOpened, setPolicyOpened] = useState(false);

  const [form, setForm] = useState(() => {
    const birthday = profile?.birthday ?? "";
    const initialRoles = profile?.volunteer_roles?.length
      ? filterSignupRolesForAge(profile.volunteer_roles, birthday)
      : [];

    return {
      full_name: profile?.full_name ?? "",
      email: profile?.email ?? "",
      phone: profile?.phone ?? "",
      birthday,
      home_street: profile?.home_street ?? "",
      home_city: profile?.home_city ?? "",
      home_state: profile?.home_state ?? "",
      home_zip: profile?.home_zip ?? "",
      home_county: profile?.home_county ?? "",
      preferred_contact_method: (profile?.preferred_contact_method ?? "") as
        | PreferredContactMethod
        | "",
      roles_requested: initialRoles as VolunteerRole[],
      prior_experience: "",
      how_heard: "",
      liability_waiver_signed: false,
      policy_signed: false,
      tnvr_certificate_uploaded: false,
      tnvr_certificate_url: null as string | null,
    };
  });

  const roleCatalog = useMemo(() => roleDescriptions, [roleDescriptions]);
  const signupRoles = useMemo(
    () => signupRoleCatalog ?? signupVolunteerRoleOptions(roleCatalog),
    [signupRoleCatalog, roleCatalog]
  );
  const visibleRoleDescriptions = filterSignupRoleDescriptions(signupRoles, form.birthday);
  const needsTnvrCert = form.roles_requested.some((role) => TNVR_ROLES.includes(role));
  const isMinor = isMinorVolunteer(form.birthday);
  const wizardSteps = useMemo(() => {
    const contentSteps: WizardStep[] = matchingVolunteerSignupSteps(
      signupSteps,
      form.roles_requested
    ).map((step) => ({
      id: `content:${step.id}`,
      label: step.name.trim() || step.title.trim() || "Next steps",
      category: "content" as const,
      description: "Information for the opportunities you selected",
      content: step,
    }));
    return [...BASE_BEFORE, ...BASE_AFTER, ...contentSteps];
  }, [form.roles_requested, signupSteps]);
  const stepIndex = Math.max(
    0,
    wizardSteps.findIndex((entry) => entry.id === stepId)
  );
  const currentStep = wizardSteps[stepIndex] ?? wizardSteps[0];

  useEffect(() => {
    if (wizardSteps.some((entry) => entry.id === stepId)) return;
    setStepId("roles");
  }, [wizardSteps, stepId]);

  useEffect(() => {
    if (signupRoleCatalog) {
      setRoleDescriptions(signupRoleCatalog);
      return;
    }

    const supabase = createClient();
    Promise.all([
      supabase.from("role_descriptions").select("*"),
      supabase.from("disabled_volunteer_roles").select("role_id"),
    ]).then(([{ data, error }, { data: disabled }]) => {
      if (!error && data) {
        const disabledRoleIds = (disabled ?? []).map((row) => row.role_id as VolunteerRole);
        setRoleDescriptions(
          resolveVolunteerRoleCatalog(data as RoleDescription[], disabledRoleIds)
        );
      }
    });
  }, [signupRoleCatalog]);

  function toggleRole(role: VolunteerRole) {
    if (!isRoleAllowedOnSignup(role, form.birthday)) return;
    setForm((prev) => ({
      ...prev,
      roles_requested: prev.roles_requested.includes(role)
        ? prev.roles_requested.filter((item) => item !== role)
        : [...prev.roles_requested, role],
    }));
  }

  async function handleCertUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const supabase = createClient();
    const prefix = profile?.id ? `applications/${profile.id}` : "applications";
    const path = `${prefix}/${Date.now()}-${file.name.replace(/\s+/g, "-")}`;
    const { error } = await supabase.storage.from("certificates").upload(path, file);
    if (!error) {
      setForm((prev) => ({
        ...prev,
        tnvr_certificate_uploaded: true,
        tnvr_certificate_url: path,
      }));
    }
  }

  function canAdvanceFromStep(entry: WizardStep | undefined) {
    if (!entry || entry.id === "about") {
      return Boolean(
        form.full_name.trim() &&
          (variant === "gate" ? true : form.email.trim()) &&
          form.phone.trim() &&
          form.birthday &&
          form.preferred_contact_method &&
          isHomeAddressComplete(form)
      );
    }
    if (entry.id === "roles") {
      return form.roles_requested.length > 0;
    }
    if (entry.id === "requirements") {
      return (
        liabilityOpened &&
        policyOpened &&
        form.liability_waiver_signed &&
        form.policy_signed
      );
    }
    return true;
  }

  async function handleSubmit() {
    setSubmitError(null);
    setSubmitting(true);

    const response = await fetch("/api/volunteers/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        email: variant === "gate" && profile ? profile.email : form.email,
        liability_waiver_opened: liabilityOpened,
        policy_opened: policyOpened,
      }),
    });
    const result = await response.json().catch(() => null);
    setSubmitting(false);

    if (!response.ok) {
      setSubmitError(result?.error ?? "Unable to submit application");
      return;
    }

    if (onSubmitted) {
      onSubmitted();
      return;
    }
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-8 pb-6 space-y-4">
            <CheckCircle className="mx-auto h-16 w-16 text-primary" />
            <div className="space-y-2">
              <h2 className="text-xl font-semibold">Application Submitted</h2>
              <p className="text-muted-foreground">
                Thank you for applying! Our team will review your application. You&apos;ll receive
                an email once you&apos;re approved and can access the volunteer portal.
              </p>
            </div>
            <Button asChild className="w-full">
              <Link href="/login">Sign in</Link>
            </Button>
            <p className="text-xs text-muted-foreground">
              Sign in with the email you used on this application to check your status after
              approval.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const bannerTitle =
    currentStep.id === "about"
      ? "About you"
      : currentStep.id === "roles"
        ? "Roles you are interested in"
        : currentStep.id === "background"
          ? "Your background"
          : currentStep.category === "content"
            ? currentStep.content.title.trim() || currentStep.label
            : "Requirements";

  const formBody = (
    <>
      <div className="flex flex-wrap justify-center gap-2 mb-6">
        {wizardSteps.map((entry, index) => (
          <div
            key={entry.id}
            className={`text-xs px-2 py-1 rounded-full border ${stepPillClass(entry.category, index, stepIndex)}`}
          >
            {entry.label}
          </div>
        ))}
      </div>

      <Card>
        <CardContent className="pt-6 space-y-4">
          {currentStep.category !== "review" && currentStep.category !== "content" && (
            <FormSectionBanner
              variant={currentStep.category}
              title={bannerTitle}
              description={currentStep.description}
            />
          )}

          {currentStep.id === "about" && (
            <div className="space-y-6">
              <VolunteerContactFieldsForm
                values={form as VolunteerContactFormValues}
                onChange={(values) =>
                  setForm((prev) => ({
                    ...prev,
                    ...values,
                    ...(values.birthday !== prev.birthday
                      ? {
                          roles_requested: filterSignupRolesForAge(
                            prev.roles_requested,
                            values.birthday
                          ),
                        }
                      : {}),
                  }))
                }
                emailReadOnly={variant === "gate"}
                showBirthday
                idPrefix="signup-contact"
              />

              <fieldset className="space-y-2 rounded-lg border p-4">
                <legend className="px-1 text-sm font-medium">
                  Preferred contact method for Team Directory
                </legend>
                <p className="text-xs text-muted-foreground">
                  Choose how teammates should reach you. Only your selected contact method and ZIP
                  code will appear in the Team Directory — your street address stays private.
                </p>
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                  {PREFERRED_CONTACT_OPTIONS.map((entry) => {
                    const selected = form.preferred_contact_method === entry.value;
                    return (
                      <button
                        key={entry.value}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, preferred_contact_method: entry.value }))
                        }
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
            </div>
          )}

          {currentStep.id === "roles" && (
            <>
              {isMinor ? (
                <p className="text-sm text-muted-foreground rounded-md border bg-muted/40 p-3">
                  Volunteers under 18 can apply for{" "}
                  {MINOR_SIGNUP_VOLUNTEER_ROLES.map((role) =>
                    volunteerRoleLabel(role, signupRoles)
                  ).join(", ")}
                  . Roles such as trapping, transport, and recovery space hosting require you to be
                  18 or older.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground rounded-md border bg-muted/40 p-3">
                  Select every role you are interested in. You can request additional roles later
                  from your volunteer profile.
                </p>
              )}
              {visibleRoleDescriptions.map((entry) => (
                <div key={entry.role_id} className="rounded-lg border p-3">
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`role-${entry.role_id}`}
                      checked={form.roles_requested.includes(entry.role_id)}
                      onCheckedChange={() => toggleRole(entry.role_id)}
                    />
                    <div>
                      <Label htmlFor={`role-${entry.role_id}`} className="font-medium">
                        {entry.label}
                      </Label>
                      <p className="text-sm text-muted-foreground mt-0.5">{entry.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}

          {currentStep.category === "content" && currentStep.content ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">
                  {currentStep.content.title.trim() || currentStep.label}
                </h2>
                <p className="text-sm text-muted-foreground">{currentStep.description}</p>
              </div>
              {currentStep.content.body.trim() ? (
                <div
                  className="prose prose-sm max-w-none text-sm leading-relaxed [&_a]:text-primary [&_a]:underline [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeIntakeAboutHtml(currentStep.content.body, { allowLinks: true }),
                  }}
                />
              ) : null}
              {currentStep.content.links.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {currentStep.content.links.map((link) => (
                    <Button key={`${link.label}-${link.url}`} type="button" variant="outline" asChild>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.label}
                      </a>
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {currentStep.id === "background" && (
            <>
              <div className="space-y-2">
                <Label>Prior experience with cats or TNVR</Label>
                <Textarea
                  value={form.prior_experience}
                  onChange={(e) => setForm({ ...form, prior_experience: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label>How did you hear about us?</Label>
                <Input
                  value={form.how_heard}
                  onChange={(e) => setForm({ ...form, how_heard: e.target.value })}
                />
              </div>
            </>
          )}

          {currentStep.id === "requirements" && (
            <>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="waiver"
                  checked={form.liability_waiver_signed}
                  disabled={!liabilityOpened}
                  onCheckedChange={(value) =>
                    setForm({ ...form, liability_waiver_signed: !!value })
                  }
                />
                <div className="space-y-1">
                  <Label htmlFor="waiver">
                    I have read and agree to the{" "}
                    <a
                      href={LIABILITY_WAIVER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline"
                      onClick={() => setLiabilityOpened(true)}
                    >
                      Liability Waiver
                    </a>
                  </Label>
                  {!liabilityOpened && (
                    <p className="text-xs text-muted-foreground">
                      Open the waiver link before you can agree.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="policy"
                  checked={form.policy_signed}
                  disabled={!policyOpened}
                  onCheckedChange={(value) => setForm({ ...form, policy_signed: !!value })}
                />
                <div className="space-y-1">
                  <Label htmlFor="policy">
                    I have read and agree to the{" "}
                    <a
                      href={POLICY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline"
                      onClick={() => setPolicyOpened(true)}
                    >
                      Policy & Procedures
                    </a>
                  </Label>
                  {!policyOpened && (
                    <p className="text-xs text-muted-foreground">
                      Open the policy link before you can agree.
                    </p>
                  )}
                </div>
              </div>
              {needsTnvrCert && (
                <div className="space-y-2 border-t pt-4">
                  <Label>TNVR certificate (optional now)</Label>
                  <p className="text-xs text-muted-foreground">
                    You can upload your TNVR certificate now or later. Before you can be assigned to a
                    trap team, staff will verify your certificate and shadow training.
                  </p>
                  <Input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleCertUpload}
                  />
                  {form.tnvr_certificate_uploaded && (
                    <p className="text-sm text-primary">Certificate uploaded successfully</p>
                  )}
                </div>
              )}
            </>
          )}

          {currentStep.id === "review" && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border border-info-border bg-info-muted/50 p-4 space-y-2">
                <p className="font-semibold text-info-muted-foreground flex items-center gap-2">
                  <User className="h-4 w-4" aria-hidden />
                  About you
                </p>
                <p>
                  {form.full_name} — {variant === "gate" && profile ? profile.email : form.email} —{" "}
                  {form.phone}
                </p>
                <p>
                  <span className="text-muted-foreground">Preferred contact method:</span>{" "}
                  {form.preferred_contact_method
                    ? preferredContactLabel(form.preferred_contact_method)
                    : "Not selected"}
                </p>
                <p>
                  <span className="text-muted-foreground">Birthday:</span> {form.birthday}
                </p>
                <p>
                  <span className="text-muted-foreground">Home address:</span>{" "}
                  {formatHomeAddress(form)}
                </p>
              </div>

              <div className="rounded-lg border border-highlight-border bg-highlight-muted/50 p-4 space-y-2">
                <p className="font-semibold text-highlight-muted-foreground flex items-center gap-2">
                  <HandHeart className="h-4 w-4" aria-hidden />
                  Roles of interest
                </p>
                <p>
                  {form.roles_requested
                    .map((role) => volunteerRoleLabel(role, signupRoles))
                    .join(", ")}
                </p>
              </div>

              <div className="rounded-lg border p-4 space-y-2">
                <p className="font-semibold">Background</p>
                {form.prior_experience && (
                  <p>
                    <span className="text-muted-foreground">Experience:</span> {form.prior_experience}
                  </p>
                )}
                {form.how_heard && (
                  <p>
                    <span className="text-muted-foreground">How you heard about us:</span>{" "}
                    {form.how_heard}
                  </p>
                )}
              </div>

              <div className="rounded-lg border p-4 space-y-1">
                <p className="font-semibold">Requirements</p>
                <p className="text-muted-foreground">
                  Liability waiver and Policy Acknowledgement complete
                  {needsTnvrCert
                    ? form.tnvr_certificate_uploaded
                      ? " · TNVR certificate uploaded"
                      : " · TNVR certificate can be provided before team assignment"
                    : ""}
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-between pt-4">
            <Button
              variant="outline"
              onClick={() => setStepId(wizardSteps[Math.max(0, stepIndex - 1)]?.id ?? "about")}
              disabled={stepIndex === 0}
            >
              <ChevronLeft className="h-4 w-4" /> Back
            </Button>
            {stepIndex < wizardSteps.length - 1 ? (
              <Button
                onClick={() => setStepId(wizardSteps[stepIndex + 1]?.id ?? currentStep.id)}
                disabled={!canAdvanceFromStep(currentStep)}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" onClick={handleSubmit} disabled={submitting}>
                {submitting ? "Submitting..." : "Submit Application"}
              </Button>
            )}
          </div>
          {submitError && <p className="text-sm text-destructive">{submitError}</p>}
        </CardContent>
      </Card>
    </>
  );

  if (variant === "gate") {
    return <div className="space-y-4">{formBody}</div>;
  }

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <Link href="/" className="mb-4 inline-flex justify-center text-primary">
            <BrandMark nameClassName="text-xl text-primary" />
          </Link>
          <h1 className="text-2xl font-bold">Volunteer Application</h1>
          <p className="text-muted-foreground mt-1">Join our team helping community cats</p>
        </div>
        {formBody}
      </div>
    </div>
  );
}
