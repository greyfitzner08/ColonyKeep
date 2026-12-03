import type { VolunteerApplicationStaffNote } from "@/lib/types";

export function normalizeVolunteerStaffNote(raw: unknown): VolunteerApplicationStaffNote | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : null;
  const applicationId =
    typeof row.application_id === "string" ? row.application_id : null;
  const body = typeof row.body === "string" ? row.body.trim() : "";
  if (!id || !applicationId || !body) return null;

  return {
    id,
    application_id: applicationId,
    body,
    author_id: typeof row.author_id === "string" ? row.author_id : null,
    author_email:
      row.author_email == null || row.author_email === ""
        ? null
        : String(row.author_email),
    author_name:
      row.author_name == null || row.author_name === ""
        ? null
        : String(row.author_name),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

export function normalizeVolunteerStaffNotes(raw: unknown): VolunteerApplicationStaffNote[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeVolunteerStaffNote)
    .filter((entry): entry is VolunteerApplicationStaffNote => Boolean(entry))
    .sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
}

export function groupVolunteerStaffNotesByApplication(
  notes: VolunteerApplicationStaffNote[]
): Record<string, VolunteerApplicationStaffNote[]> {
  const grouped: Record<string, VolunteerApplicationStaffNote[]> = {};
  for (const note of notes) {
    const list = grouped[note.application_id] ?? [];
    list.push(note);
    grouped[note.application_id] = list;
  }
  return grouped;
}
