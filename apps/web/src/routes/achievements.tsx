import { createFileRoute } from "@tanstack/react-router";
import { achievementsLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/achievements/page";

export const Route = createFileRoute("/achievements")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loader: () =>
    achievementsLoader().catch((error: unknown) => {
      console.error("[achievements] Could not load:", error);
      return { player: null, progression: null };
    }),
  // A puzzle changes this page, so the copy from before it is never shown first.
  gcTime: 0,
  head: () =>
    metadataHead({
      title: "Medals | Rebuzzle",
      description:
        "Every Rebuzzle rank and medal, from your first solve to the ones that are nearly impossible.",
    }),
  component: Page,
});
