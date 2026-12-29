import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page, { type UnsubscribeSearch } from "@/pages/unsubscribe/page";

export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  loaderDeps: ({ search }) => search,
  loader: ({ location }): UnsubscribeSearch =>
    Object.fromEntries(new URLSearchParams(location.searchStr)),
  head: () => metadataHead({ title: "Unsubscribe | Rebuzzle" }),
  component: Page,
});
