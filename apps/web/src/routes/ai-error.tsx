import { createFileRoute } from "@tanstack/react-router";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/ai-error/page";

export const Route = createFileRoute("/ai-error")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["ai-error.tsx"]),
  component: Page,
});
