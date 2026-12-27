import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { communityLoader } from "@/lib/page-loaders";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/community/page"));
export const Route = createFileRoute("/community")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    communityLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: () => metadataHead(PAGE_METADATA["community.tsx"]),
  component: function RoutePage() {
    return <Page />;
  },
});
