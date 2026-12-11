import { createServiceClient } from "@/lib/supabase/server";

export type SeededLibraryDocument = {
  title: string;
  section: string;
  description: string;
  body_markdown: string;
  view_roles?: string[];
  /** When true, refresh body/description on active docs that fail `needsRefresh`. */
  refreshActive?: boolean;
  needsRefresh?: (existing: {
    body_markdown: string | null;
    description: string | null;
  }) => boolean;
};

/**
 * Idempotent seed for built-in Resources docs.
 * Soft-deleted rows (`is_active = false`) are left alone so admin deletes stick.
 */
export async function ensureSeededLibraryDocument(
  seed: SeededLibraryDocument
): Promise<void> {
  const service = await createServiceClient();

  const { data: existing } = await service
    .from("library_documents")
    .select("id, body_markdown, description, is_active")
    .eq("title", seed.title)
    .eq("section", seed.section)
    .maybeSingle();

  if (existing?.id) {
    // Admin deleted this document — do not resurrect it.
    if (existing.is_active === false) return;

    if (
      seed.refreshActive &&
      seed.needsRefresh?.({
        body_markdown: existing.body_markdown,
        description: existing.description,
      })
    ) {
      await service
        .from("library_documents")
        .update({
          body_markdown: seed.body_markdown,
          description: seed.description,
        })
        .eq("id", existing.id);
    }
    return;
  }

  await service.from("library_documents").insert({
    title: seed.title,
    description: seed.description,
    file_url: "",
    section: seed.section,
    view_roles: seed.view_roles ?? ["admin", "tnvr_team", "volunteer"],
    is_active: true,
    body_markdown: seed.body_markdown,
  });
}
