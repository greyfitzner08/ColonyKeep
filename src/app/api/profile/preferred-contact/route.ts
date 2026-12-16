import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getEmailValidationError, parsePrimaryEmail } from "@/lib/email-utils";
import { parsePreferredContactMethod } from "@/lib/volunteers/preferred-contact";
import { syncVolunteerContactRecords } from "@/lib/volunteers/contact-sync";

export async function POST(request: NextRequest) {
  const { profile, response } = await requireApiRole([
    "admin",
    "volunteer",
    "tnvr_team",
  ]);
  if (response || !profile) return response;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const method = parsePreferredContactMethod(
    body.preferred_contact_method ?? body.preferredContactMethod
  );

  if (!method) {
    return NextResponse.json(
      { error: "Select Text, Phone, or Email as your preferred contact method." },
      { status: 400 }
    );
  }

  const submittedPhone = typeof body.phone === "string" ? body.phone.trim() : undefined;
  const submittedEmail = typeof body.email === "string" ? body.email.trim() : undefined;

  const effectivePhone = submittedPhone !== undefined ? submittedPhone : (profile.phone ?? "").trim();
  const effectiveEmailRaw = submittedEmail !== undefined ? submittedEmail : profile.email;

  if ((method === "text" || method === "phone") && !effectivePhone) {
    return NextResponse.json(
      { error: "Enter a phone number to use Text or Phone as your preferred contact method." },
      { status: 400 }
    );
  }

  const service = await createServiceClient();
  let finalEmail = profile.email;
  let finalPhone = profile.phone ?? null;

  if (method === "email" && submittedEmail !== undefined) {
    const normalized = parsePrimaryEmail(effectiveEmailRaw);
    const emailError = getEmailValidationError(effectiveEmailRaw);
    if (!normalized || emailError) {
      return NextResponse.json(
        { error: emailError ?? "Enter a valid email address." },
        { status: 400 }
      );
    }

    if (normalized !== profile.email.trim().toLowerCase()) {
      const syncResult = await syncVolunteerContactRecords(service, {
        userId: profile.id,
        previousEmail: profile.email,
        fields: { email: normalized },
        updateAuthEmail: true,
      });
      if (syncResult.error) {
        return NextResponse.json({ error: syncResult.error }, { status: 400 });
      }
      finalEmail = syncResult.email ?? normalized;
    }
  } else if (
    (method === "text" || method === "phone") &&
    submittedPhone !== undefined &&
    submittedPhone !== (profile.phone ?? "").trim()
  ) {
    const syncResult = await syncVolunteerContactRecords(service, {
      userId: profile.id,
      previousEmail: profile.email,
      fields: { phone: submittedPhone },
      updateAuthEmail: false,
    });
    if (syncResult.error) {
      return NextResponse.json({ error: syncResult.error }, { status: 400 });
    }
    finalPhone = submittedPhone;
  }

  const { error: profileError } = await service
    .from("profiles")
    .update({ preferred_contact_method: method })
    .eq("id", profile.id);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  await service
    .from("volunteer_applications")
    .update({ preferred_contact_method: method })
    .ilike("email", finalEmail);

  return NextResponse.json({
    success: true,
    preferred_contact_method: method,
    email: finalEmail,
    phone: finalPhone,
  });
}
