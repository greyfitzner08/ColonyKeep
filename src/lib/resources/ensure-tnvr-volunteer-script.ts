import { ensureSeededLibraryDocument } from "@/lib/resources/ensure-library-document";
import { TNVR_VOLUNTEER_SCRIPT_MARKDOWN } from "@/lib/resources/tnvr-volunteer-script";

const TITLE = "TNVR Volunteer Script";
const SECTION = "Handbook";
const DESCRIPTION =
  "Start-to-finish case work for TNVR Team volunteers: claim, trap, log clinic results, and close.";

/**
 * Seeds the printable TNVR volunteer script once.
 * Does not overwrite admin edits, and does not resurrect soft-deleted copies.
 */
export async function ensureTnvrVolunteerScriptDocument(): Promise<void> {
  await ensureSeededLibraryDocument({
    title: TITLE,
    section: SECTION,
    description: DESCRIPTION,
    body_markdown: TNVR_VOLUNTEER_SCRIPT_MARKDOWN,
  });
}
