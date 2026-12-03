"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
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
  onNotesChange: (
    applicationId: string,
    updater: (current: VolunteerApplicationStaffNote[]) => VolunteerApplicationStaffNote[]
  ) => void;
}

export function VolunteerStaffNotes({
  applicationId,
  notes,
  authorName,
  authorEmail,
  onNotesChange,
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

    const optimisticId = `optimistic-${crypto.randomUUID()}`;
    const optimistic: VolunteerApplicationStaffNote = {
      id: optimisticId,
      application_id: applicationId,
      body,
      author_id: null,
      author_email: authorEmail || null,
      author_name: authorName || authorEmail || "Admin",
      created_at: new Date().toISOString(),
    };

    // Match case notes: clear the box and show the entry immediately.
    setText("");
    setError(null);
    setSaving(true);
    onNotesChange(applicationId, (current) => [...current, optimistic]);

    try {
      const response = await fetch("/api/volunteers/application-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId, text: body }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setError(getApiErrorMessage(result, "Unable to save note"));
        setText(body);
        onNotesChange(applicationId, (current) =>
          current.filter((note) => note.id !== optimisticId)
        );
        return;
      }

      const saved = result?.note as VolunteerApplicationStaffNote | null | undefined;
      if (saved?.id) {
        onNotesChange(applicationId, (current) =>
          current.map((note) => (note.id === optimisticId ? saved : note))
        );
      }
    } catch {
      setError("Unable to save note");
      setText(body);
      onNotesChange(applicationId, (current) =>
        current.filter((note) => note.id !== optimisticId)
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="overflow-hidden rounded-md border bg-card p-0">
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={2}
            className="min-h-[4.5rem] resize-y rounded-none border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
            placeholder="Log an onboarding call, email, or follow-up…"
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void handleAdd();
              }
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={saving || !text.trim()}
            onClick={() => void handleAdd()}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {saving ? "Saving…" : "Add note"}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            Saved as {authorName}
            {authorEmail ? ` · ${authorEmail}` : ""} · ⌘/Ctrl+Enter
          </p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </div>

      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No admin notes yet. Use Add note to leave the first comment for the team.
        </p>
      ) : (
        <div className="space-y-2">
          {sorted.map((note) => (
            <div key={note.id} className="rounded-md border bg-card px-3 py-2 text-sm leading-relaxed">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(note.created_at)}
                </span>
                <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                  Note
                </Badge>
                {(note.author_name || note.author_email) && (
                  <span className="text-xs text-muted-foreground">
                    {note.author_name ?? note.author_email}
                  </span>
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
