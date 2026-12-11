import type { HistoryEntry, HistoryNoteColor } from "@/lib/types";
import { cn } from "@/lib/utils";

export const HISTORY_NOTE_COLORS: { value: HistoryNoteColor; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "amber", label: "Amber" },
  { value: "blue", label: "Blue" },
  { value: "green", label: "Green" },
  { value: "red", label: "Red" },
];

export const HISTORY_NOTE_SWATCH: Record<HistoryNoteColor, string> = {
  default: "bg-background border-2 border-muted-foreground/30",
  amber: "bg-warning border-2 border-warning",
  blue: "bg-info border-2 border-info",
  green: "bg-success border-2 border-success",
  red: "bg-destructive border-2 border-destructive",
};

export function historyEntryLabel(entry: HistoryEntry): string {
  if (entry.action === "note") return "Note";
  if (entry.action === "status_change") return "Status change";
  if (entry.action === "follow_up_completed") return "Follow-up completed";
  if (entry.action === "public_progress_update") return "Public colony update";
  if (entry.action === "reported_counts_corrected") return "Reported counts";
  if (entry.action === "closure_outcome_updated") return "Close outcome updated";
  if (entry.action === "closure_notes_updated") return "Closure notes updated";
  if (entry.action === "closed") return "Closed";
  return entry.action.replace(/_/g, " ");
}

export function historyEntryBody(entry: HistoryEntry): string {
  return entry.details?.trim() || entry.action.replace(/_/g, " ");
}

export function historyEntryClasses(entry: HistoryEntry): string {
  const color = entry.text_color ?? "default";

  return cn(
    "rounded-md border px-3 py-2 text-sm leading-relaxed",
    entry.follow_up && !entry.follow_up_completed && "border-warning",
    color === "default" && "bg-card",
    color === "amber" && "border-warning-border bg-warning-muted text-warning-muted-foreground",
    color === "blue" && "border-info-border bg-info-muted text-info-muted-foreground",
    color === "green" && "border-success-border bg-success-muted text-success-muted-foreground",
    color === "red" && "border-destructive-border bg-destructive-muted text-destructive-muted-foreground"
  );
}

export function historyNotePreviewEntry(input: {
  text: string;
  follow_up: boolean;
  text_color: HistoryNoteColor;
}): HistoryEntry {
  return {
    timestamp: new Date().toISOString(),
    action: "note",
    actor_email: null,
    actor_name: null,
    details: input.text || "Your note preview…",
    highlighted: false,
    follow_up: input.follow_up,
    text_color: input.text_color,
  };
}
