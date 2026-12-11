import { ensureSeededLibraryDocument } from "@/lib/resources/ensure-library-document";
import { TNVR_VIDEO_TUTORIAL_SCRIPT_MARKDOWN } from "@/lib/resources/tnvr-video-tutorial-script";

const TITLE = "TNVR Video Tutorial Script";
const SECTION = "Handbook";
const DESCRIPTION =
  "Narration to read aloud for a TNVR Team screen recording: claim, contact, trap, Add cats, close.";

/**
 * Seeds the TNVR video narration script once.
 * Does not overwrite admin edits, and does not resurrect soft-deleted copies.
 */
export async function ensureTnvrVideoTutorialScriptDocument(): Promise<void> {
  await ensureSeededLibraryDocument({
    title: TITLE,
    section: SECTION,
    description: DESCRIPTION,
    body_markdown: TNVR_VIDEO_TUTORIAL_SCRIPT_MARKDOWN,
  });
}
