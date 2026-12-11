import {
  PLATFORM_USER_FLOWS_DOC_VERSION,
  PLATFORM_USER_FLOWS_MARKDOWN,
} from "@/lib/resources/platform-user-flows";
import { ensureSeededLibraryDocument } from "@/lib/resources/ensure-library-document";

const TITLE = "Platform User Flows";
const SECTION = "Handbook";
const DESCRIPTION =
  "Start-to-finish guide by platform role: Administrator, TNVR, and Volunteer.";

function needsHandbookRefresh(body: string | null | undefined): boolean {
  if (!body?.trim()) return true;
  if (!body.includes(`flows-doc-version: ${PLATFORM_USER_FLOWS_DOC_VERSION}`)) return true;
  // Legacy copies that predate the version marker / current product.
  if (body.includes("Inquiry Queue")) return true;
  if (body.includes("**Inquiry Team**")) return true;
  if (body.includes("Appointments (reserve clinic slots")) return true;
  if (body.includes("Sign Up (or join waitlist)")) return true;
  if (body.includes("that unlock more tools")) return true;
  if (body.includes("Unclaimed") || body.includes("My claims")) return true;
  if (!body.includes("Page access is controlled by platform role")) return true;
  if (!body.includes("All Cases")) return true;
  if (!body.includes("Follow-up banner")) return true;
  return false;
}

/**
 * Ensures the Platform User Flows handbook exists and matches the current seed
 * when the stored version is behind (idempotent). Soft-deleted copies stay deleted.
 */
export async function ensurePlatformUserFlowsDocument(): Promise<void> {
  await ensureSeededLibraryDocument({
    title: TITLE,
    section: SECTION,
    description: DESCRIPTION,
    body_markdown: PLATFORM_USER_FLOWS_MARKDOWN,
    refreshActive: true,
    needsRefresh: ({ body_markdown }) => needsHandbookRefresh(body_markdown),
  });
}
