import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { isValidEmail, parsePrimaryEmail } from "@/lib/email-utils";
import { formatPhoneNumber } from "@/lib/phone";
import {
  methodsRequireEmail,
  methodsRequirePhone,
  parsePreferredContactMethod,
  parsePreferredContactMethods,
  validatePreferredContactDetails,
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
  const rawMethods = body.preferred_contact_methods ?? body.preferredContactMethods;
  const parsedMethods = parsePreferredContactMethods(rawMethods);

  if (!primary || (rawMethods !== undefined && parsedMethods.length === 0)) {
    return NextResponse.json(
      { error: "Select at least one preferred contact method (Text, Phone, or Email) and choose a primary method." },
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

  const validationError = validatePreferredContactDetails({
    methods,
    primary,
    phone: effectivePhone,
    email: effectiveEmailRaw,
  });

  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const contactUpdates: VolunteerContactUpdate = {};
  let updateAuthEmail = false;
  let finalEmail = profile.email;
  let finalPhone = profile.phone ?? null;

  if (methodsRequireEmail(methods) && submittedEmail !== undefined) {
    const normalized = parsePrimaryEmail(effectiveEmailRaw);
    if (!normalized || !isValidEmail(effectiveEmailRaw)) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    if (normalized !== profile.email.trim().toLowerCase()) {
      contactUpdates.email = normalized;
      updateAuthEmail = true;
    }
  }

  if (methodsRequirePhone(methods) && submittedPhone !== undefined) {
    const formattedPhone = formatPhoneNumber(submittedPhone);
    if (formattedPhone !== (profile.phone ?? "").trim()) {
      contactUpdates.phone = formattedPhone;
      finalPhone = formattedPhone;
    }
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
