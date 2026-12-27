import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { leaderboardLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/leaderboard/page"));
export const Route = createFileRoute("/leaderboard")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    leaderboardLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: () => metadataHead({ title: "Leaderboard | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
