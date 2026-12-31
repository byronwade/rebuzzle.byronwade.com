import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/journal/page";

export const Route = createFileRoute("/journal")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () =>
    metadataHead({
      title: "Journal | Rebuzzle",
      description:
        "Revisit completed Rebuzzle connections, study clues without spoilers, and save personal solving notes.",
    }),
  component: Page,
});
