import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { gameOverLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/game-over/page"));
export const Route = createFileRoute("/game-over")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    gameOverLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: () => metadataHead({ title: "Game Over | Rebuzzle" }),
  component: function RoutePage() {
    return <Page searchParams={Promise.resolve(Route.useSearch())} />;
  },
});
