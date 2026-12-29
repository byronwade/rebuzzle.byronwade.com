import { createFileRoute } from "@tanstack/react-router";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/ai-quota-exceeded/page";

export const Route = createFileRoute("/ai-quota-exceeded")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["ai-quota-exceeded.tsx"]),
  component: Page,
});
