import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/archive/page";

export const Route = createFileRoute("/archive")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () =>
    metadataHead({
      title: "Puzzle Archive | Rebuzzle",
      description:
        "Replay past daily Rebuzzle puzzles with three fresh unscored guesses and progressive hints.",
    }),
  component: Page,
});
