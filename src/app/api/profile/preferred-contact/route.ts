import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getEmailValidationError, parsePrimaryEmail } from "@/lib/email-utils";
import {
  methodsRequireEmail,
  methodsRequirePhone,
  parsePreferredContactMethod,
  parsePreferredContactMethods,
} from "@/lib/volunteers/preferred-contact";
import { syncVolunteerContactRecords } from "@/lib/volunteers/contact-sync";
import type { VolunteerContactUpdate } from "@/lib/volunteers/contact-fields";

export async function POST(request: NextRequest) {
  const { profile, response } = await requireApiRole([
    "admin",
    "volunteer",
    "tnvr_team",
  ]);
  if (response || !profile) return response;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const primary = parsePreferredContactMethod(
    body.preferred_contact_method ?? body.preferredContactMethod
  );
  const parsedMethods = parsePreferredContactMethods(
    body.preferred_contact_methods ?? body.preferredContactMethods
  );

  if (!primary) {
    return NextResponse.json(
      { error: "Select a primary contact method (Text, Phone, or Email)." },
      { status: 400 }
    );
  }

  const methods =
    parsedMethods.length > 0
      ? [primary, ...parsedMethods.filter((method) => method !== primary)]
      : [primary];

  const submittedPhone = typeof body.phone === "string" ? body.phone.trim() : undefined;
  const submittedEmail = typeof body.email === "string" ? body.email.trim() : undefined;

  const effectivePhone = submittedPhone !== undefined ? submittedPhone : (profile.phone ?? "").trim();
  const effectiveEmailRaw = submittedEmail !== undefined ? submittedEmail : profile.email;

  if (methodsRequirePhone(methods) && !effectivePhone) {
    return NextResponse.json(
      { error: "Enter a phone number to include Text or Phone as a contact method." },
      { status: 400 }
    );
  }

  const contactUpdates: VolunteerContactUpdate = {};
  let updateAuthEmail = false;
  let finalEmail = profile.email;
  let finalPhone = profile.phone ?? null;

  if (methodsRequireEmail(methods) && submittedEmail !== undefined) {
    const normalized = parsePrimaryEmail(effectiveEmailRaw);
    const emailError = getEmailValidationError(effectiveEmailRaw);
    if (!normalized || emailError) {
      return NextResponse.json(
        { error: emailError ?? "Enter a valid email address." },
        { status: 400 }
      );
    }

    if (normalized !== profile.email.trim().toLowerCase()) {
      contactUpdates.email = normalized;
      updateAuthEmail = true;
    }
  }

  if (
    methodsRequirePhone(methods) &&
    submittedPhone !== undefined &&
    submittedPhone !== (profile.phone ?? "").trim()
  ) {
    contactUpdates.phone = submittedPhone;
    finalPhone = submittedPhone;
  }

  const service = await createServiceClient();

  if (Object.keys(contactUpdates).length > 0) {
    const syncResult = await syncVolunteerContactRecords(service, {
      userId: profile.id,
      previousEmail: profile.email,
      fields: contactUpdates,
      updateAuthEmail,
    });
    if (syncResult.error) {
      return NextResponse.json({ error: syncResult.error }, { status: 400 });
    }
    if (syncResult.email) {
      finalEmail = syncResult.email;
    }
  }

  const { error: profileError } = await service
    .from("profiles")
    .update({
      preferred_contact_method: primary,
      preferred_contact_methods: methods,
    })
    .eq("id", profile.id);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  await service
    .from("volunteer_applications")
    .update({
      preferred_contact_method: primary,
      preferred_contact_methods: methods,
    })
    .ilike("email", finalEmail);

  return NextResponse.json({
    success: true,
    preferred_contact_method: primary,
    preferred_contact_methods: methods,
    email: finalEmail,
    phone: finalPhone,
  });
}
