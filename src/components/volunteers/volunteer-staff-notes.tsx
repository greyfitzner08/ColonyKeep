"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/utils";
import type { VolunteerApplicationStaffNote } from "@/lib/types";
import { Plus } from "lucide-react";

interface VolunteerStaffNotesProps {
  applicationId: string;
  notes: VolunteerApplicationStaffNote[];
  authorName: string;
  authorEmail: string;
  onNoteAdded: (note: VolunteerApplicationStaffNote) => void;
}

export function VolunteerStaffNotes({
  applicationId,
  notes,
  authorName,
  authorEmail,
  onNoteAdded,
}: VolunteerStaffNotesProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sorted = [...notes].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  async function handleAdd() {
    const body = text.trim();
    if (!body || saving) return;

    setSaving(true);
    setError(null);
    const response = await fetch("/api/volunteers/application-note", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ applicationId, text: body }),
    });
    const result = await response.json().catch(() => null);
    setSaving(false);

    if (!response.ok) {
      setError(getApiErrorMessage(result, "Unable to save note"));
      return;
    }

    if (result?.note) {
      onNoteAdded(result.note as VolunteerApplicationStaffNote);
    }
    setText("");
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          placeholder="Add an onboarding note for other admins…"
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void handleAdd();
            }
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={saving || !text.trim()}
            onClick={() => void handleAdd()}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {saving ? "Saving…" : "Add note"}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Saved as {authorName}
            {authorEmail ? ` · ${authorEmail}` : ""}
          </p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No admin notes yet. Add the first note so the team can track onboarding progress.
        </p>
      ) : (
        <div className="space-y-2">
          {sorted.map((note) => (
            <div key={note.id} className="rounded-md border bg-card px-3 py-2 text-sm">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>{formatDateTime(note.created_at)}</span>
                {(note.author_name || note.author_email) && (
                  <span>{note.author_name ?? note.author_email}</span>
                )}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{note.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
