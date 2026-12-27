import { createFileRoute, isNotFound } from "@tanstack/react-router";
import { lazy } from "react";
import { puzzleTypeLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/puzzles/[type]/page"));
export const Route = createFileRoute("/puzzles_/$type")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    puzzleTypeLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: ({ loaderData, matches }) =>
    matches.some((match) => isNotFound(match.error))
      ? metadataHead({ title: "Page not found | Rebuzzle", robots: { index: false, follow: true } })
      : loaderData && "head" in loaderData
        ? loaderData.head
        : metadataHead({ title: "Puzzles $Type | Rebuzzle" }),
  component: function RoutePage() {
    return <Page params={Promise.resolve(Route.useParams())} />;
  },
});
