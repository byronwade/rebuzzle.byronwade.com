import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { homeLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/page"));
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    homeLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: ({ loaderData }) =>
    loaderData && "head" in loaderData
      ? loaderData.head
      : metadataHead({ title: "Daily rebus puzzle | Rebuzzle" }),
  component: function RoutePage() {
    return <Page searchParams={Promise.resolve(Route.useSearch())} />;
  },
});
