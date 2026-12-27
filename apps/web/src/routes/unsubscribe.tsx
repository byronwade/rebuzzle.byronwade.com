import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { unsubscribeLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/unsubscribe/page"));
export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    unsubscribeLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: () => metadataHead({ title: "Unsubscribe | Rebuzzle" }),
  component: function RoutePage() {
    return <Page searchParams={Promise.resolve(Route.useSearch())} />;
  },
});
