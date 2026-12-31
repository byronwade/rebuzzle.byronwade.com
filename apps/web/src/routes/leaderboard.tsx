import { createFileRoute } from "@tanstack/react-router";
import { boardFrom } from "@/lib/leaderboard";
import { leaderboardLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/leaderboard/page";

export const Route = createFileRoute("/leaderboard")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) => {
    const search = Object.fromEntries(new URLSearchParams(location.searchStr));
    // Offline, the page can still offer to try again instead of giving way to an error screen.
    return leaderboardLoader({ data: { params, search } }).catch(() => ({
      board: boardFrom(search.list),
      players: null,
      you: null,
    }));
  },
  head: () => metadataHead({ title: "Leaderboard | Rebuzzle" }),
  component: Page,
});
