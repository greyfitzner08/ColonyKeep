import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/api/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { normalizeVolunteerStaffNote } from "@/lib/volunteers/staff-notes";

export async function POST(request: NextRequest) {
  const { profile, response } = await requireApiRole(["admin"]);
  if (response) return response;

  const body = await request.json().catch(() => null);
  const applicationId =
    typeof body?.applicationId === "string" ? body.applicationId : undefined;
  const text = String(body?.text ?? "").trim();

  if (!applicationId || !text) {
    return NextResponse.json(
      { error: "Missing applicationId or note text" },
      { status: 400 }
    );
  }

  const service = await createServiceClient();
  const { data: existing, error: loadError } = await service
    .from("volunteer_applications")
    .select("id")
    .eq("id", applicationId)
    .maybeSingle();

  if (loadError) {
    return NextResponse.json({ error: loadError.message }, { status: 400 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Volunteer application not found" }, { status: 404 });
  }

  const authorName = (profile!.full_name ?? profile!.email ?? "Admin").trim() || "Admin";
  const authorEmail = profile!.email ?? null;
  const now = new Date().toISOString();

  const { data: inserted, error: insertError } = await service
    .from("volunteer_application_staff_notes")
    .insert({
      application_id: applicationId,
      body: text,
      author_id: profile!.id ?? null,
      author_email: authorEmail,
      author_name: authorName,
      created_at: now,
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    return NextResponse.json(
      { error: insertError?.message ?? "Unable to save note" },
      { status: 400 }
    );
  }

  // Keep legacy admin_notes as a preview for list badges / follow-up detail.
  await service
    .from("volunteer_applications")
    .update({
      admin_notes: text,
      reviewed_by: authorEmail,
      reviewed_at: now,
    })
    .eq("id", applicationId);

  const note = normalizeVolunteerStaffNote(inserted);
  if (!note) {
    return NextResponse.json(
      {
        note: {
          id: String(inserted.id),
          application_id: applicationId,
          body: text,
          author_id: profile!.id ?? null,
          author_email: authorEmail,
          author_name: authorName,
          created_at: now,
        },
      },
      { status: 200 }
    );
  }

  return NextResponse.json({ note });
}
