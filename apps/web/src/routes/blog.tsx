import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { blogLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/blog/page"));
export const Route = createFileRoute("/blog")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    blogLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: ({ loaderData }) =>
    loaderData && "head" in loaderData
      ? loaderData.head
      : metadataHead({ title: "Blog | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
