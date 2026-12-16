"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { formatPhoneNumber } from "@/lib/phone";
import { Cat, ChevronLeft, ChevronRight, CheckCircle, User, ExternalLink } from "lucide-react";
import { BrandMark } from "@/components/branding/brand-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AboutUsStep } from "@/components/intake/about-us-step";
import { QueueSnapshot } from "@/components/intake/queue-snapshot";
import { AddressAutocomplete } from "@/components/forms/address-autocomplete";
import { CountySelect } from "@/components/forms/county-select";
import { resolveCountyFromAutocomplete } from "@/lib/counties";
import {
  MECKLENBURG_RESOURCES_URL,
  getMecklenburgServiceAreaBlock,
  isMecklenburgCountyName,
  isMecklenburgZip,
  normalizeZip5,
} from "@/lib/mecklenburg-service-area";
import type { CommunityIntakeSubmission } from "@/lib/cases/public-intake";
import {
  buildFeederFieldsFromIntake,
  reporterIsColonyFeeder,
} from "@/lib/cases/public-intake";
import {
  intakeTotalCats,
  matchIntakeHelpFunnelRule,
  type IntakeHelpFunnelRule,
} from "@/lib/intake/help-funnel";
import { intakeAboutPlainText, sanitizeIntakeAboutHtml } from "@/lib/intake-about-html";

const STEPS = [
  {
    label: "About Us",
    category: "intro" as const,
    description: "Who we are and how community help works",
  },
  {
    label: "About You",
    category: "reporter" as const,
    description: "Who is reporting this colony and how we can reach you",
  },
  {
    label: "Colony Location",
    category: "colony" as const,
    description: "Where the cats live",
  },
  {
    label: "About the Cats",
    category: "colony" as const,
    description: (
      <>
        How many cats are left to be fixed (TNVR’d), and what is happening at the colony.{" "}
        <strong>Do not count cats that are already fixed.</strong>
      </>
    ),
  },
  {
    label: "How You Can Help",
    category: "reporter" as const,
    description: "Your trapping experience and willingness to assist",
  },
  {
    label: "Review",
    category: "review" as const,
    description: "Confirm your report before submitting",
  },
];

function FormSectionBanner({
  variant,
  title,
  description,
}: {
  variant: "reporter" | "colony";
  title: string;
  description: ReactNode;
}) {
  const Icon = variant === "reporter" ? User : Cat;
  const styles =
    variant === "reporter"
      ? "border-info-border bg-info-muted text-info-muted-foreground"
      : "border-warning-border bg-warning-muted text-warning-muted-foreground";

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

const EMPTY_FORM: CommunityIntakeSubmission = {
  contact_first_name: "",
  contact_last_name: "",
  contact_street: "",
  contact_city: "",
  contact_state: "",
  contact_zip: "",
  contact_county: "",
  contact_email: "",
  contact_phone: "",
  relationship_to_cats: "",
  colony_address: "",
  colony_city: "",
  colony_state: "",
  colony_county: "",
  colony_zip: "",
  colony_lat: null,
  colony_lng: null,
  apartment_name: "",
  kittens_under_8_weeks: 0,
  cats_over_8_weeks: 0,
  pregnant_count: 0,
  feeding_cats: "",
  feeder_if_not: "",
  trapping_experience: "",
  need_traps: "",
  willing_to_trap_transport: "",
  able_to_trap_transport: "",
  has_recovery_space: "",
  intake_notes: "",
  how_heard: "",
  consent_communications: false,
};

function homeAddressComplete(form: CommunityIntakeSubmission) {
  return Boolean(
    form.contact_street.trim() &&
      form.contact_city.trim() &&
      form.contact_zip.trim() &&
      form.contact_county.trim()
  );
}

function copyHomeAddressToColony(form: CommunityIntakeSubmission): CommunityIntakeSubmission {
  return {
    ...form,
    colony_address: form.contact_street,
    colony_city: form.contact_city,
    colony_state: form.contact_state,
    colony_zip: form.contact_zip,
    colony_county: form.contact_county,
    colony_lat: null,
    colony_lng: null,
  };
}

function formatHomeAddress(form: CommunityIntakeSubmission) {
  return [form.contact_street, form.contact_city, form.contact_state, form.contact_zip]
    .filter(Boolean)
    .join(", ");
}

const invalidInputClass = "border-destructive focus-visible:ring-destructive";

const HOW_HEARD_OPTIONS = [
  "Facebook",
  "Nextdoor",
  "Instagram",
  "Google",
  "Friend/Family",
  "Other",
] as const;

type HowHeardOption = (typeof HOW_HEARD_OPTIONS)[number];

function composeHowHeard(choice: HowHeardOption | "", other: string) {
  if (!choice) return "";
  if (choice === "Other") {
    const detail = other.trim();
    return detail ? `Other: ${detail}` : "";
  }
  return choice;
}

type IntakeFieldErrorKey =
  | "service_county"
  | "contact_first_name"
  | "contact_last_name"
  | "contact_street"
  | "contact_city"
  | "contact_zip"
  | "contact_email"
  | "contact_phone"
  | "colony_address"
  | "colony_city"
  | "colony_zip"
  | "colony_county"
  | "cat_counts"
  | "feeding_cats"
  | "trapping_experience"
  | "need_traps"
  | "willing_to_trap_transport"
  | "able_to_trap_transport"
  | "has_recovery_space"
  | "how_heard"
  | "how_heard_other";

type IntakeFieldErrors = Partial<Record<IntakeFieldErrorKey, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function countyError(county: string): string | null {
  if (!county.trim()) {
    return "Select the county where the colony is located. Choose Mecklenburg County to continue.";
  }
  if (!isMecklenburgCountyName(county)) {
    return "Select Mecklenburg County. We can only help colonies in Mecklenburg County right now.";
  }
  return null;
}

function zipFieldError(zip: string, county: string, place: string): string | null {
  const trimmed = zip.trim();
  if (!trimmed) {
    return `Enter the 5-digit ZIP code for the ${place}.`;
  }
  const digits = normalizeZip5(trimmed);
  if (digits.length !== 5) {
    return `Enter a 5-digit ZIP code for the ${place}. Use only the numbers, like 28202.`;
  }
  if (isMecklenburgCountyName(county) && !isMecklenburgZip(digits)) {
    return "That ZIP code is outside Mecklenburg County. Check it for a typo, or enter a Mecklenburg County ZIP.";
  }
  return null;
}

function homeFieldErrors(form: CommunityIntakeSubmission): IntakeFieldErrors {
  const errors: IntakeFieldErrors = {};
  if (!form.contact_street.trim()) {
    errors.contact_street =
      "Enter your home street address. Start typing and choose an address from the list if one appears.";
  }
  if (!form.contact_city.trim()) {
    errors.contact_city = "Enter the city for your home address.";
  }
  const zipMessage = zipFieldError(form.contact_zip, form.contact_county || form.colony_county, "home address");
  if (zipMessage) errors.contact_zip = zipMessage;
  return errors;
}

function reporterFieldErrors(form: CommunityIntakeSubmission, county: string): IntakeFieldErrors {
  const errors: IntakeFieldErrors = {};
  const countyMessage = countyError(county);
  if (countyMessage) errors.service_county = countyMessage;
  if (county.trim() && !isMecklenburgCountyName(county)) {
    return errors;
  }
  if (!form.contact_first_name.trim()) {
    errors.contact_first_name = "Enter your first name.";
  }
  if (!form.contact_last_name.trim()) {
    errors.contact_last_name = "Enter your last name.";
  }
  Object.assign(errors, homeFieldErrors(form));
  const email = form.contact_email.trim();
  if (!email) {
    errors.contact_email = "Enter your email address so we can contact you about this colony.";
  } else if (!EMAIL_RE.test(email)) {
    errors.contact_email = "Enter a full email address, like name@example.com.";
  }
  const phoneDigits = form.contact_phone.replace(/\D/g, "");
  if (!form.contact_phone.trim()) {
    errors.contact_phone = "Enter your phone number so we can contact you about this colony.";
  } else if (phoneDigits.length < 10) {
    errors.contact_phone = "Enter a phone number with at least 10 digits, including the area code.";
  }
  return errors;
}

function locationFieldErrors(
  form: CommunityIntakeSubmission,
  colonySameAsHome: boolean
): IntakeFieldErrors {
  if (colonySameAsHome) {
    return homeFieldErrors(form);
  }
  const errors: IntakeFieldErrors = {};
  if (!form.colony_address.trim()) {
    errors.colony_address =
      "Enter the colony street address. Start typing and choose an address from the list if one appears.";
  }
  if (!form.colony_city.trim()) {
    errors.colony_city = "Enter the city where the colony is located.";
  }
  const countyMessage = countyError(form.colony_county);
  if (countyMessage) errors.colony_county = countyMessage;
  const zipMessage = zipFieldError(form.colony_zip, form.colony_county, "colony");
  if (zipMessage) errors.colony_zip = zipMessage;
  return errors;
}

function yesNoAnswered(value: string): boolean {
  return value === "Yes" || value === "No";
}

function catsFieldErrors(form: CommunityIntakeSubmission): IntakeFieldErrors {
  const errors: IntakeFieldErrors = {};
  const cats = Math.max(0, Math.floor(form.cats_over_8_weeks ?? 0));
  const kittens = Math.max(0, Math.floor(form.kittens_under_8_weeks ?? 0));
  if (cats + kittens < 1) {
    errors.cat_counts = "Enter at least one cat or kitten. The total cannot be zero.";
  }
  if (!yesNoAnswered(form.feeding_cats)) {
    errors.feeding_cats = "Say whether you are feeding the cats.";
  }
  return errors;
}

function helpFieldErrors(
  form: CommunityIntakeSubmission,
  howHeardChoice: HowHeardOption | "",
  howHeardOther: string
): IntakeFieldErrors {
  const errors: IntakeFieldErrors = {};
  if (!yesNoAnswered(form.trapping_experience)) {
    errors.trapping_experience = "Say whether you have trapping experience.";
  }
  if (!yesNoAnswered(form.need_traps)) {
    errors.need_traps = "Say whether you need to borrow traps.";
  }
  if (!yesNoAnswered(form.willing_to_trap_transport)) {
    errors.willing_to_trap_transport = "Say whether you are willing to trap and transport.";
  }
  if (!yesNoAnswered(form.able_to_trap_transport)) {
    errors.able_to_trap_transport = "Say whether you are able to trap and transport.";
  }
  if (!yesNoAnswered(form.has_recovery_space)) {
    errors.has_recovery_space = "Say whether you have a place to hold cats before and after surgery.";
  }
  if (!howHeardChoice) {
    errors.how_heard = "Tell us how you heard about us.";
  } else if (howHeardChoice === "Other" && !howHeardOther.trim()) {
    errors.how_heard_other = "Please tell us how you heard about us.";
  } else if (!form.how_heard.trim()) {
    errors.how_heard = "Tell us how you heard about us.";
  }
  return errors;
}

function scrollToIntakeField(key: string) {
  window.setTimeout(() => {
    document.getElementById(`intake-${key}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, 50);
}

function OutOfServiceAreaNotice({ reason }: { reason: "county" | "zip" }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-warning-border bg-warning-muted px-4 py-3 text-warning-muted-foreground space-y-2"
    >
      <p className="font-semibold">
        {reason === "zip"
          ? "That ZIP code is outside Mecklenburg County"
          : "We can only help in Mecklenburg County right now"}
      </p>
      <p className="text-sm leading-relaxed">
        Friends of Feral Felines is unable to help with colonies in other counties at this time.
        Please use the link below to find TNVR and community-cat resources in neighboring counties.
      </p>
      <a
        href={MECKLENBURG_RESOURCES_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-warning-muted-foreground underline underline-offset-2 hover:text-warning-muted-foreground"
      >
        Community cat resources by county
        <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      </a>
    </div>
  );
}

const CONTACT_ADDRESS_FIELDS = new Set<keyof CommunityIntakeSubmission>([
  "contact_street",
  "contact_city",
  "contact_state",
  "contact_zip",
  "contact_county",
]);

function YesNoSelect({
  value,
  onChange,
  id,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
  invalid?: boolean;
}) {
  return (
    <Select value={value || "unset"} onValueChange={(v) => onChange(v === "unset" ? "" : v)}>
      <SelectTrigger
        id={id}
        aria-invalid={invalid || undefined}
        className={invalid ? invalidInputClass : undefined}
      >
        <SelectValue placeholder="Select..." />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="unset">Select...</SelectItem>
        <SelectItem value="Yes">Yes</SelectItem>
        <SelectItem value="No">No</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function ColonyIntakeForm({
  aboutMessage,
  donateUrl,
  donateText,
  helpFunnelRules = [],
}: {
  aboutMessage: string;
  donateUrl: string | null;
  donateText: string;
  helpFunnelRules?: IntakeHelpFunnelRule[];
}) {
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [caseNumber, setCaseNumber] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<IntakeFieldErrors>({});
  const [form, setForm] = useState<CommunityIntakeSubmission>(EMPTY_FORM);
  const [colonySameAsHome, setColonySameAsHome] = useState(true);
  const [howHeardChoice, setHowHeardChoice] = useState<HowHeardOption | "">("");
  const [howHeardOther, setHowHeardOther] = useState("");

  function clearFieldError(key: IntakeFieldErrorKey) {
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function update<K extends keyof CommunityIntakeSubmission>(
    field: K,
    value: CommunityIntakeSubmission[K]
  ) {
    if (
      field === "contact_first_name" ||
      field === "contact_last_name" ||
      field === "contact_street" ||
      field === "contact_city" ||
      field === "contact_zip" ||
      field === "contact_email" ||
      field === "contact_phone" ||
      field === "colony_address" ||
      field === "colony_city" ||
      field === "colony_zip" ||
      field === "colony_county" ||
      field === "trapping_experience" ||
      field === "need_traps" ||
      field === "willing_to_trap_transport" ||
      field === "able_to_trap_transport" ||
      field === "has_recovery_space" ||
      field === "how_heard"
    ) {
      clearFieldError(field);
    }
    if (field === "cats_over_8_weeks" || field === "kittens_under_8_weeks") {
      clearFieldError("cat_counts");
    }
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (colonySameAsHome && CONTACT_ADDRESS_FIELDS.has(field)) {
        return copyHomeAddressToColony(next);
      }
      return next;
    });
  }

  function setColonySameAsHomeChecked(checked: boolean) {
    setColonySameAsHome(checked);
    if (checked) {
      setForm((prev) => copyHomeAddressToColony(prev));
    } else {
      setForm((prev) => ({
        ...prev,
        colony_address: "",
        colony_city: "",
        colony_state: "",
        // Keep the service-area county the user already confirmed.
        colony_county: prev.colony_county || prev.contact_county,
        colony_zip: "",
        colony_lat: null,
        colony_lng: null,
      }));
    }
  }

  function setServiceCounty(county: string) {
    clearFieldError("service_county");
    clearFieldError("colony_county");
    const normalized = isMecklenburgCountyName(county) ? "Mecklenburg" : county;
    setForm((prev) => {
      const next = {
        ...prev,
        colony_county: normalized,
        contact_county: colonySameAsHome ? normalized : prev.contact_county || normalized,
      };
      return colonySameAsHome ? copyHomeAddressToColony(next) : next;
    });
  }

  function intakeFormForSubmission(current = form) {
    return colonySameAsHome ? copyHomeAddressToColony(current) : current;
  }

  function handleRelationshipChange(value: string) {
    if (/\bfeeder\b/i.test(value)) clearFieldError("feeding_cats");
    setForm((prev) => {
      const next = { ...prev, relationship_to_cats: value };
      if (/\bfeeder\b/i.test(value)) {
        next.feeding_cats = "Yes";
        next.feeder_if_not = "";
      }
      if (colonySameAsHome) {
        return copyHomeAddressToColony(next);
      }
      return next;
    });
  }

  function handleFeedingCatsChange(value: string) {
    clearFieldError("feeding_cats");
    setForm((prev) => ({
      ...prev,
      feeding_cats: value,
      feeder_if_not: value === "Yes" ? "" : prev.feeder_if_not,
    }));
  }

  const showFeederPreview = reporterIsColonyFeeder(form);
  const feederPreview = showFeederPreview ? buildFeederFieldsFromIntake(intakeFormForSubmission()) : null;

  const serviceCounty = form.colony_county || form.contact_county;
  const serviceZip = form.colony_zip || form.contact_zip;
  const serviceAreaBlock = getMecklenburgServiceAreaBlock({
    county: serviceCounty,
    zip: serviceZip,
  });
  const inServiceCounty = isMecklenburgCountyName(serviceCounty);
  // Only lock non-county fields when the county itself is out of area.
  // A bad ZIP must stay editable so typos can be fixed.
  const remainderLocked = Boolean(serviceCounty.trim()) && !inServiceCounty;

  function errorsForStep(currentStep: number): IntakeFieldErrors {
    if (currentStep === 1) return reporterFieldErrors(form, serviceCounty);
    if (currentStep === 2) return locationFieldErrors(form, colonySameAsHome);
    if (currentStep === 3) return catsFieldErrors(form);
    if (currentStep === 4) return helpFieldErrors(form, howHeardChoice, howHeardOther);
    return {};
  }

  function goToNextStep() {
    const found = errorsForStep(step);
    setFieldErrors(found);
    const firstError = Object.keys(found)[0];
    if (firstError) {
      scrollToIntakeField(firstError);
      return;
    }
    if (step === 2 && colonySameAsHome) {
      setForm((prev) => copyHomeAddressToColony(prev));
    }
    setStep((current) => current + 1);
  }

  async function handleSubmit() {
    setSubmitError(null);
    const aboutYouErrors = errorsForStep(1);
    if (Object.keys(aboutYouErrors).length > 0) {
      setFieldErrors(aboutYouErrors);
      setStep(1);
      scrollToIntakeField(Object.keys(aboutYouErrors)[0]);
      return;
    }
    const locationErrors = errorsForStep(2);
    if (Object.keys(locationErrors).length > 0) {
      setFieldErrors(locationErrors);
      setStep(2);
      scrollToIntakeField(Object.keys(locationErrors)[0]);
      return;
    }
    const catsErrors = errorsForStep(3);
    if (Object.keys(catsErrors).length > 0) {
      setFieldErrors(catsErrors);
      setStep(3);
      scrollToIntakeField(Object.keys(catsErrors)[0]);
      return;
    }
    const helpErrors = errorsForStep(4);
    if (Object.keys(helpErrors).length > 0) {
      setFieldErrors(helpErrors);
      setStep(4);
      scrollToIntakeField(Object.keys(helpErrors)[0]);
      return;
    }

    const submission = {
      ...intakeFormForSubmission(),
      consent_communications: true,
    };
    const submitBlock = getMecklenburgServiceAreaBlock({
      county: submission.colony_county || submission.contact_county,
      zip: submission.colony_zip || submission.contact_zip,
    });
    if (!isMecklenburgCountyName(submission.colony_county || submission.contact_county) || submitBlock) {
      setSubmitError(
        submitBlock === "zip"
          ? "That ZIP code is outside Mecklenburg County. We can only help colonies in Mecklenburg County at this time."
          : "We can only help colonies in Mecklenburg County at this time."
      );
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/help-requests/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submission),
      });
      const result = await response.json().catch(() => null);

      if (response.ok && result?.caseNumber) {
        setCaseNumber(result.caseNumber);
        setSubmitted(true);
      } else {
        setSubmitError(result?.error ?? "Unable to submit request. Please try again.");
      }
    } catch {
      setSubmitError("Network error — check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    const helpResources = matchIntakeHelpFunnelRule(helpFunnelRules, {
      trapping_experience: form.trapping_experience,
      need_traps: form.need_traps,
      willing_to_trap_transport: form.willing_to_trap_transport,
      able_to_trap_transport: form.able_to_trap_transport,
      has_recovery_space: form.has_recovery_space,
      total_cats: intakeTotalCats(form.cats_over_8_weeks, form.kittens_under_8_weeks),
    });
    const helpBodyHtml = helpResources
      ? sanitizeIntakeAboutHtml(helpResources.body, { allowLinks: true })
      : "";
    const showHelpResources = Boolean(
      helpResources &&
        (helpResources.title.trim() ||
          intakeAboutPlainText(helpBodyHtml).trim() ||
          helpResources.links.length > 0)
    );

    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="max-w-lg w-full text-center">
          <CardContent className="pt-8 pb-6 space-y-5">
            <CheckCircle className="mx-auto h-16 w-16 text-primary" />
            <div className="space-y-1">
              <h2 className="text-xl font-semibold sm:text-2xl">Request Submitted</h2>
              <p className="text-muted-foreground">
                Thank you. Our team will review your report and contact you soon.
              </p>
            </div>

            <div className="rounded-lg border-2 border-primary/30 bg-primary/5 px-4 py-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Your case number
              </p>
              <p className="text-3xl font-bold tracking-wide text-foreground sm:text-4xl break-all">
                {caseNumber}
              </p>
            </div>

            <div className="rounded-lg border border-warning-border bg-warning-muted px-4 py-3 text-left text-sm text-warning-muted-foreground space-y-2">
              <p className="font-semibold">Please save this case number</p>
              <p className="leading-relaxed">
              Our volunteer team uses this case number to track your colony submission, so please reference it as volunteers work with you on this case.
              </p>
            </div>

            {showHelpResources && helpResources ? (
              <div className="rounded-lg border border-primary/25 bg-primary/5 px-4 py-4 text-left space-y-3">
                {helpResources.title.trim() ? (
                  <p className="font-semibold text-foreground">{helpResources.title.trim()}</p>
                ) : (
                  <p className="font-semibold text-foreground">Recommended next steps</p>
                )}
                {intakeAboutPlainText(helpBodyHtml).trim() ? (
                  <div
                    className="text-sm leading-[1.15] text-foreground/90 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_li]:my-0 [&_p]:my-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: helpBodyHtml }}
                  />
                ) : null}
                {helpResources.links.length > 0 ? (
                  <div className="flex flex-col gap-2 pt-1">
                    {helpResources.links.map((link) => (
                      <Button key={`${link.label}-${link.url}`} type="button" asChild variant="outline">
                        <a href={link.url} target="_blank" rel="noopener noreferrer">
                          {link.label}
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <QueueSnapshot />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <Link href="/login" className="mb-4 inline-flex justify-center text-primary">
            <BrandMark nameClassName="text-xl text-primary" />
          </Link>
          <h1 className="text-xl font-bold sm:text-2xl">Report Community Cats in Mecklenburg County</h1>
          <p className="text-muted-foreground mt-1">
            We currently serve community cats in Mecklenburg County, NC. Your report goes to our team of volunteers.
          </p>
          <div className="mx-auto mt-5 max-w-md rounded-lg border border-primary/25 bg-primary/5 px-4 py-3.5 text-center">
            <p className="text-sm font-medium text-foreground">Already reported a colony?</p>
            <Button type="button" asChild className="mt-2.5 w-full sm:w-auto">
              <Link href="/update-case">Update your case progress</Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-6">
          {STEPS.map((entry, i) => (
            <div
              key={entry.label}
              className={`text-xs px-2 py-1 rounded-full border ${
                i === step
                  ? entry.category === "colony"
                    ? "bg-warning text-warning-foreground border-warning"
                    : entry.category === "reporter"
                      ? "bg-info text-info-foreground border-info"
                      : "bg-primary text-primary-foreground border-primary"
                  : i < step
                    ? entry.category === "colony"
                      ? "bg-warning-muted text-warning-muted-foreground border-warning-border"
                      : entry.category === "reporter"
                        ? "bg-info-muted text-info-muted-foreground border-info-border"
                        : "bg-primary/20 text-primary border-primary/20"
                    : "bg-muted text-muted-foreground border-transparent"
              }`}
            >
              {entry.label}
            </div>
          ))}
        </div>

        <Card>
          <CardContent className="pt-6 space-y-4">
            {serviceAreaBlock && <OutOfServiceAreaNotice reason={serviceAreaBlock} />}

            {STEPS[step].category !== "review" &&
              STEPS[step].category !== "intro" && (
                <FormSectionBanner
                  variant={STEPS[step].category}
                  title={
                    STEPS[step].category === "reporter"
                      ? "Questions about you"
                      : "Questions about the colony"
                  }
                  description={STEPS[step].description}
                />
              )}

            {step === 0 && (
              <AboutUsStep
                message={aboutMessage}
                donateUrl={donateUrl}
                donateText={donateText}
                allowLinks
              />
            )}

            {step === 1 && (
              <>
                <CountySelect
                  id="intake-service_county"
                  label="County where the colony is located"
                  value={serviceCounty}
                  onChange={setServiceCounty}
                  required
                  error={fieldErrors.service_county}
                />
                {!serviceCounty.trim() && !fieldErrors.service_county && (
                  <p className="text-sm text-muted-foreground">
                    Select Mecklenburg County to continue with this form.
                  </p>
                )}

                <fieldset disabled={remainderLocked} className="space-y-4 disabled:opacity-60">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="intake-contact_first_name">Your first name</Label>
                      <Input
                        id="intake-contact_first_name"
                        value={form.contact_first_name}
                        onChange={(e) => update("contact_first_name", e.target.value)}
                        required
                        aria-invalid={Boolean(fieldErrors.contact_first_name)}
                        className={fieldErrors.contact_first_name ? invalidInputClass : undefined}
                      />
                      {fieldErrors.contact_first_name && (
                        <p className="text-sm text-destructive">{fieldErrors.contact_first_name}</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="intake-contact_last_name">Your last name</Label>
                      <Input
                        id="intake-contact_last_name"
                        value={form.contact_last_name}
                        onChange={(e) => update("contact_last_name", e.target.value)}
                        required
                        aria-invalid={Boolean(fieldErrors.contact_last_name)}
                        className={fieldErrors.contact_last_name ? invalidInputClass : undefined}
                      />
                      {fieldErrors.contact_last_name && (
                        <p className="text-sm text-destructive">{fieldErrors.contact_last_name}</p>
                      )}
                    </div>
                  </div>
                  <AddressAutocomplete
                    id="intake-contact_street"
                    label="Your home street address"
                    defaultValue={form.contact_street}
                    required
                    error={fieldErrors.contact_street}
                    onAddressChange={(address) => update("contact_street", address)}
                    onSelect={(parts) => {
                      update("contact_street", parts.address);
                      update("contact_city", parts.city);
                      update("contact_state", parts.state);
                      update("contact_zip", parts.zip);
                      const resolved = resolveCountyFromAutocomplete(parts.county, parts.state);
                      if (resolved) {
                        update("contact_county", resolved);
                        if (colonySameAsHome) {
                          update("colony_county", resolved);
                        }
                      }
                    }}
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="intake-contact_city">Your city</Label>
                      <Input
                        id="intake-contact_city"
                        value={form.contact_city}
                        onChange={(e) => update("contact_city", e.target.value)}
                        required
                        aria-invalid={Boolean(fieldErrors.contact_city)}
                        className={fieldErrors.contact_city ? invalidInputClass : undefined}
                      />
                      {fieldErrors.contact_city && (
                        <p className="text-sm text-destructive">{fieldErrors.contact_city}</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>Your state</Label>
                      <Input
                        value={form.contact_state}
                        onChange={(e) => update("contact_state", e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="intake-contact_zip">Your ZIP code</Label>
                    <Input
                      id="intake-contact_zip"
                      value={form.contact_zip}
                      onChange={(e) => update("contact_zip", e.target.value)}
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      aria-invalid={Boolean(fieldErrors.contact_zip)}
                      className={fieldErrors.contact_zip ? invalidInputClass : undefined}
                    />
                    {fieldErrors.contact_zip && (
                      <p className="text-sm text-destructive">{fieldErrors.contact_zip}</p>
                    )}
                    {serviceAreaBlock === "zip" && (
                      <p className="text-sm text-warning-muted-foreground">
                        Edit the ZIP above if this was a typo — the form will unlock once it matches
                        Mecklenburg County.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="intake-contact_email">Your email</Label>
                    <Input
                      id="intake-contact_email"
                      type="email"
                      value={form.contact_email}
                      onChange={(e) => update("contact_email", e.target.value)}
                      required
                      aria-invalid={Boolean(fieldErrors.contact_email)}
                      className={fieldErrors.contact_email ? invalidInputClass : undefined}
                    />
                    {fieldErrors.contact_email && (
                      <p className="text-sm text-destructive">{fieldErrors.contact_email}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="intake-contact_phone">Your phone number</Label>
                    <Input
                      id="intake-contact_phone"
                      type="tel"
                      value={form.contact_phone}
                      onChange={(e) => update("contact_phone", e.target.value)}
                      required
                      aria-invalid={Boolean(fieldErrors.contact_phone)}
                      className={fieldErrors.contact_phone ? invalidInputClass : undefined}
                    />
                    {fieldErrors.contact_phone && (
                      <p className="text-sm text-destructive">{fieldErrors.contact_phone}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Your relationship to the cats</Label>
                    <Input
                      value={form.relationship_to_cats}
                      onChange={(e) => handleRelationshipChange(e.target.value)}
                      placeholder="e.g. Feeder, property owner, neighbor"
                    />
                  </div>
                  <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3">
                    <Checkbox
                      id="colony_same_as_home"
                      checked={colonySameAsHome}
                      onCheckedChange={(checked) => setColonySameAsHomeChecked(!!checked)}
                      className="mt-0.5"
                    />
                    <div className="space-y-1">
                      <Label htmlFor="colony_same_as_home" className="font-normal leading-snug">
                        The cat colony is at this same address
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Check this if you don&apos;t need to enter a separate colony location later.
                      </p>
                    </div>
                  </div>
                </fieldset>
              </>
            )}

            {step === 2 && (
              <fieldset disabled={remainderLocked} className="space-y-4 disabled:opacity-60">
                <div className="flex items-start gap-2 rounded-lg border p-3">
                  <Checkbox
                    id="colony_same_as_home_step1"
                    checked={colonySameAsHome}
                    onCheckedChange={(checked) => setColonySameAsHomeChecked(!!checked)}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="colony_same_as_home_step1" className="font-normal leading-snug">
                      The cat colony is at my home address
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      We&apos;ll use the address you entered on the previous step.
                    </p>
                  </div>
                </div>

                {colonySameAsHome && (
                  <>
                    {homeAddressComplete(form) ? (
                      <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
                        <p className="font-medium">Colony location</p>
                        <p>
                          {formatHomeAddress(form)}
                          {form.contact_county ? ` (${form.contact_county} County)` : ""}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4 rounded-md border border-dashed p-4">
                        <p className="text-sm text-muted-foreground">
                          Please complete your home address on the previous step, or uncheck the box
                          above to enter a separate colony location.
                        </p>
                        <AddressAutocomplete
                          id="intake-contact_street"
                          label="Your home street address"
                          defaultValue={form.contact_street}
                          required
                          error={fieldErrors.contact_street}
                          onAddressChange={(address) => update("contact_street", address)}
                          onSelect={(parts) => {
                            update("contact_street", parts.address);
                            update("contact_city", parts.city);
                            update("contact_state", parts.state);
                            update("contact_zip", parts.zip);
                            const resolved = resolveCountyFromAutocomplete(parts.county, parts.state);
                            if (resolved) {
                              update("contact_county", resolved);
                              update("colony_county", resolved);
                            }
                          }}
                        />
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label htmlFor="intake-contact_city">Your city</Label>
                            <Input
                              id="intake-contact_city"
                              value={form.contact_city}
                              onChange={(e) => update("contact_city", e.target.value)}
                              required
                              aria-invalid={Boolean(fieldErrors.contact_city)}
                              className={fieldErrors.contact_city ? invalidInputClass : undefined}
                            />
                            {fieldErrors.contact_city && (
                              <p className="text-sm text-destructive">{fieldErrors.contact_city}</p>
                            )}
                          </div>
                          <div className="space-y-2">
                            <Label>Your state</Label>
                            <Input
                              value={form.contact_state}
                              onChange={(e) => update("contact_state", e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="intake-contact_zip">Your ZIP code</Label>
                          <Input
                            id="intake-contact_zip"
                            value={form.contact_zip}
                            onChange={(e) => update("contact_zip", e.target.value)}
                            required
                            inputMode="numeric"
                            autoComplete="postal-code"
                            aria-invalid={Boolean(fieldErrors.contact_zip)}
                            className={fieldErrors.contact_zip ? invalidInputClass : undefined}
                          />
                          {fieldErrors.contact_zip && (
                            <p className="text-sm text-destructive">{fieldErrors.contact_zip}</p>
                          )}
                          {serviceAreaBlock === "zip" && (
                            <p className="text-sm text-warning-muted-foreground">
                              Edit the ZIP above if this was a typo — the form will unlock once it
                              matches Mecklenburg County.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {!colonySameAsHome && (
                  <>
                    <AddressAutocomplete
                      id="intake-colony_address"
                      label="Colony address"
                      defaultValue={form.colony_address}
                      required
                      error={fieldErrors.colony_address}
                      onAddressChange={(address) => update("colony_address", address)}
                      onSelect={(parts) => {
                        update("colony_address", parts.address);
                        update("colony_city", parts.city);
                        update("colony_state", parts.state);
                        const resolved = resolveCountyFromAutocomplete(parts.county, parts.state);
                        if (resolved) update("colony_county", resolved);
                        update("colony_zip", parts.zip);
                        if (parts.lat) update("colony_lat", parts.lat);
                        if (parts.lng) update("colony_lng", parts.lng);
                      }}
                    />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="intake-colony_city">Colony City</Label>
                        <Input
                          id="intake-colony_city"
                          value={form.colony_city}
                          onChange={(e) => update("colony_city", e.target.value)}
                          required
                          aria-invalid={Boolean(fieldErrors.colony_city)}
                          className={fieldErrors.colony_city ? invalidInputClass : undefined}
                        />
                        {fieldErrors.colony_city && (
                          <p className="text-sm text-destructive">{fieldErrors.colony_city}</p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>Colony State</Label>
                        <Input
                          value={form.colony_state}
                          onChange={(e) => update("colony_state", e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="intake-colony_zip">Colony ZIP Code</Label>
                        <Input
                          id="intake-colony_zip"
                          value={form.colony_zip}
                          onChange={(e) => update("colony_zip", e.target.value)}
                          required
                          inputMode="numeric"
                          autoComplete="postal-code"
                          aria-invalid={Boolean(fieldErrors.colony_zip)}
                          className={fieldErrors.colony_zip ? invalidInputClass : undefined}
                        />
                        {fieldErrors.colony_zip && (
                          <p className="text-sm text-destructive">{fieldErrors.colony_zip}</p>
                        )}
                        {serviceAreaBlock === "zip" && (
                          <p className="text-sm text-warning-muted-foreground">
                            Edit the ZIP above if this was a typo — the form will unlock once it
                            matches Mecklenburg County.
                          </p>
                        )}
                      </div>
                      <CountySelect
                        id="intake-colony_county"
                        label="Colony county"
                        value={form.colony_county}
                        onChange={setServiceCounty}
                        required
                        error={fieldErrors.colony_county}
                      />
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label>Apartment community name (if applicable)</Label>
                  <Input
                    value={form.apartment_name}
                    onChange={(e) => update("apartment_name", e.target.value)}
                  />
                </div>
              </fieldset>
            )}

            {step === 3 && (
              <>
                <div id="intake-cat_counts" className="space-y-2">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Cats over 4 months</Label>
                      <NumberInput
                        integer
                        min={0}
                        zeroAsPlaceholder
                        placeholder="0"
                        aria-invalid={Boolean(fieldErrors.cat_counts)}
                        className={fieldErrors.cat_counts ? invalidInputClass : undefined}
                        value={form.cats_over_8_weeks}
                        onValueChange={(value) => {
                          if (typeof value === "number") update("cats_over_8_weeks", value);
                        }}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Kittens under 4 months</Label>
                      <NumberInput
                        integer
                        min={0}
                        zeroAsPlaceholder
                        placeholder="0"
                        aria-invalid={Boolean(fieldErrors.cat_counts)}
                        className={fieldErrors.cat_counts ? invalidInputClass : undefined}
                        value={form.kittens_under_8_weeks}
                        onValueChange={(value) => {
                          if (typeof value === "number") update("kittens_under_8_weeks", value);
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Count only cats still needing TNVR. Enter at least one cat or kitten total.
                  </p>
                  {fieldErrors.cat_counts ? (
                    <p className="text-sm text-destructive">{fieldErrors.cat_counts}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label>Number you suspect are pregnant</Label>
                  <NumberInput
                    integer
                    min={0}
                    zeroAsPlaceholder
                    placeholder="0"
                    value={form.pregnant_count}
                    onValueChange={(value) => {
                      if (typeof value === "number") update("pregnant_count", value);
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-feeding_cats">Are you feeding the cats?</Label>
                  <YesNoSelect
                    id="intake-feeding_cats"
                    invalid={Boolean(fieldErrors.feeding_cats)}
                    value={form.feeding_cats}
                    onChange={handleFeedingCatsChange}
                  />
                  {fieldErrors.feeding_cats && (
                    <p className="text-sm text-destructive">{fieldErrors.feeding_cats}</p>
                  )}
                </div>
                {showFeederPreview && feederPreview && (
                  <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
                    <p className="font-medium">Colony feeder</p>
                    <p className="text-muted-foreground">
                      We&apos;ll save this from your contact info — no need to enter it again.
                    </p>
                    <p>{feederPreview.feeder_name}</p>
                    <p>
                      {[formatPhoneNumber(feederPreview.feeder_phone), feederPreview.feeder_email]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p>
                      {[
                        feederPreview.feeder_street,
                        feederPreview.feeder_city,
                        feederPreview.feeder_state,
                        feederPreview.feeder_zip,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                      {feederPreview.feeder_county ? ` (${feederPreview.feeder_county} County)` : ""}
                    </p>
                  </div>
                )}
                {form.feeding_cats === "No" && (
                  <div className="space-y-2">
                    <Label>If you are not feeding, who is?</Label>
                    <Input
                      value={form.feeder_if_not}
                      onChange={(e) => update("feeder_if_not", e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Anything else you would like us to know about this colony?</Label>
                  <Textarea
                    value={form.intake_notes}
                    onChange={(e) => update("intake_notes", e.target.value)}
                    rows={4}
                    placeholder="Injuries, medical concerns, access issues, timing..."
                  />
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="intake-trapping_experience">Do you have trapping experience?</Label>
                  <YesNoSelect
                    id="intake-trapping_experience"
                    invalid={Boolean(fieldErrors.trapping_experience)}
                    value={form.trapping_experience}
                    onChange={(value) => update("trapping_experience", value)}
                  />
                  {fieldErrors.trapping_experience && (
                    <p className="text-sm text-destructive">{fieldErrors.trapping_experience}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-need_traps">Do you need to borrow traps?</Label>
                  <YesNoSelect
                    id="intake-need_traps"
                    invalid={Boolean(fieldErrors.need_traps)}
                    value={form.need_traps}
                    onChange={(value) => update("need_traps", value)}
                  />
                  {fieldErrors.need_traps && (
                    <p className="text-sm text-destructive">{fieldErrors.need_traps}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-willing_to_trap_transport">Are you willing to trap and transport?</Label>
                  <YesNoSelect
                    id="intake-willing_to_trap_transport"
                    invalid={Boolean(fieldErrors.willing_to_trap_transport)}
                    value={form.willing_to_trap_transport}
                    onChange={(value) => update("willing_to_trap_transport", value)}
                  />
                  {fieldErrors.willing_to_trap_transport && (
                    <p className="text-sm text-destructive">{fieldErrors.willing_to_trap_transport}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-able_to_trap_transport">Are you able to trap and transport?</Label>
                  <YesNoSelect
                    id="intake-able_to_trap_transport"
                    invalid={Boolean(fieldErrors.able_to_trap_transport)}
                    value={form.able_to_trap_transport}
                    onChange={(value) => update("able_to_trap_transport", value)}
                  />
                  {fieldErrors.able_to_trap_transport && (
                    <p className="text-sm text-destructive">{fieldErrors.able_to_trap_transport}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-has_recovery_space">Do you have a place to hold cats before and after surgery?</Label>
                  <YesNoSelect
                    id="intake-has_recovery_space"
                    invalid={Boolean(fieldErrors.has_recovery_space)}
                    value={form.has_recovery_space}
                    onChange={(value) => update("has_recovery_space", value)}
                  />
                  {fieldErrors.has_recovery_space && (
                    <p className="text-sm text-destructive">{fieldErrors.has_recovery_space}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="intake-how_heard">How did you hear about us?</Label>
                  <Select
                    value={howHeardChoice || "__none__"}
                    onValueChange={(value) => {
                      const choice =
                        value === "__none__" ? "" : (value as HowHeardOption);
                      setHowHeardChoice(choice);
                      clearFieldError("how_heard");
                      clearFieldError("how_heard_other");
                      if (choice === "Other") {
                        update("how_heard", composeHowHeard(choice, howHeardOther));
                      } else {
                        setHowHeardOther("");
                        update("how_heard", composeHowHeard(choice, ""));
                      }
                    }}
                  >
                    <SelectTrigger
                      id="intake-how_heard"
                      aria-invalid={Boolean(fieldErrors.how_heard)}
                      className={fieldErrors.how_heard ? invalidInputClass : undefined}
                    >
                      <SelectValue placeholder="Select an option" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Select an option...</SelectItem>
                      {HOW_HEARD_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.how_heard && (
                    <p className="text-sm text-destructive">{fieldErrors.how_heard}</p>
                  )}
                </div>
                {howHeardChoice === "Other" ? (
                  <div className="space-y-2">
                    <Label htmlFor="intake-how_heard_other">Please tell us how you heard about us</Label>
                    <Input
                      id="intake-how_heard_other"
                      value={howHeardOther}
                      aria-invalid={Boolean(fieldErrors.how_heard_other)}
                      className={fieldErrors.how_heard_other ? invalidInputClass : undefined}
                      onChange={(e) => {
                        const next = e.target.value;
                        setHowHeardOther(next);
                        clearFieldError("how_heard_other");
                        update("how_heard", composeHowHeard("Other", next));
                      }}
                    />
                    {fieldErrors.how_heard_other && (
                      <p className="text-sm text-destructive">{fieldErrors.how_heard_other}</p>
                    )}
                  </div>
                ) : null}
              </>
            )}

            {step === 5 && (
              <div className="space-y-4 text-sm">
                <div className="rounded-lg border border-info-border bg-info-muted/50 p-4 space-y-2">
                  <p className="font-semibold text-info-muted-foreground flex items-center gap-2">
                    <User className="h-4 w-4" aria-hidden />
                    About you
                  </p>
                  <p>
                    {form.contact_first_name} {form.contact_last_name} — {form.contact_email} —{" "}
                    {formatPhoneNumber(form.contact_phone)}
                  </p>
                  {form.relationship_to_cats && (
                    <p>
                      <span className="text-muted-foreground">Relationship to cats:</span>{" "}
                      {form.relationship_to_cats}
                    </p>
                  )}
                  {form.how_heard && (
                    <p>
                      <span className="text-muted-foreground">How you heard about us:</span>{" "}
                      {form.how_heard}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-warning-border bg-warning-muted/50 p-4 space-y-2">
                  <p className="font-semibold text-warning-muted-foreground flex items-center gap-2">
                    <Cat className="h-4 w-4" aria-hidden />
                    About the colony
                  </p>
                  <p>
                    {form.colony_address}, {form.colony_city}, {form.colony_state} {form.colony_zip}{" "}
                    ({form.colony_county})
                  </p>
                  <p>
                    {form.cats_over_8_weeks} cats over 4 months, {form.kittens_under_8_weeks} kittens
                    under 4 months, {form.pregnant_count} suspected pregnant
                  </p>
                  {form.feeding_cats && (
                    <p>
                      <span className="text-muted-foreground">Feeding cats:</span> {form.feeding_cats}
                      {form.feeding_cats === "No" && form.feeder_if_not
                        ? ` — feeder: ${form.feeder_if_not}`
                        : ""}
                    </p>
                  )}
                  {form.intake_notes && (
                    <p>
                      <span className="text-muted-foreground">Colony notes:</span> {form.intake_notes}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border p-4 space-y-1">
                  <p className="font-semibold">Your help with trapping</p>
                  <p className="text-muted-foreground">
                    Experience: {form.trapping_experience || "—"} · Need traps: {form.need_traps || "—"}{" "}
                    · Willing to trap/transport: {form.willing_to_trap_transport || "—"} · Able to
                    trap/transport: {form.able_to_trap_transport || "—"} · Recovery space:{" "}
                    {form.has_recovery_space || "—"}
                  </p>
                </div>
              </div>
            )}

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(step - 1)} disabled={step === 0}>
                <ChevronLeft className="h-4 w-4" /> Back
              </Button>
              {step < STEPS.length - 1 ? (
                <Button onClick={goToNextStep}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={handleSubmit} disabled={submitting}>
                  {submitting ? "Submitting..." : "Submit Request"}
                </Button>
              )}
            </div>
            {Object.keys(fieldErrors).length > 0 && (
              <div role="alert" className="space-y-1 text-sm text-destructive">
                <p className="font-medium">Please fix the highlighted fields before continuing.</p>
              </div>
            )}
            {submitError && <p className="text-sm text-destructive">{submitError}</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
