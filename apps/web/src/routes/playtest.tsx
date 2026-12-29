import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/playtest/page";

export const Route = createFileRoute("/playtest")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Playtest | Rebuzzle" }),
  component: Page,
});
