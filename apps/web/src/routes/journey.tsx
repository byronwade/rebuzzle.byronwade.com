import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/journey/page";

export const Route = createFileRoute("/journey")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () =>
    metadataHead({
      title: "Journey | Rebuzzle",
      description:
        "Your Rebuzzle rank, daily streak, weekly trail, closest medals, puzzle archive, journal, and 12-month track record.",
    }),
  component: Page,
});
