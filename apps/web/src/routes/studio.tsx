import { createFileRoute } from "@tanstack/react-router";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/studio/page";

export const Route = createFileRoute("/studio")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["studio.tsx"]),
  component: Page,
});
