import { createFileRoute, isNotFound } from "@tanstack/react-router";
import { lazy } from "react";
import { blogPostLoader } from "@/lib/page-loaders";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/blog/[slug]/page"));
export const Route = createFileRoute("/blog_/$slug")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ params, location }) =>
    blogPostLoader({
      data: { params, search: Object.fromEntries(new URLSearchParams(location.searchStr)) },
    }),
  head: ({ loaderData, matches }) =>
    matches.some((match) => isNotFound(match.error))
      ? metadataHead({ title: "Page not found | Rebuzzle", robots: { index: false, follow: true } })
      : loaderData && "head" in loaderData
        ? loaderData.head
        : metadataHead({ title: "Blog $Slug | Rebuzzle" }),
  component: function RoutePage() {
    return <Page params={Promise.resolve(Route.useParams())} />;
  },
});
