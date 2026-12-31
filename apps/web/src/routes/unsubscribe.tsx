import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page, { type UnsubscribeSearch } from "@/pages/unsubscribe/page";

export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (search: Record<string, unknown>): UnsubscribeSearch => ({
    token:
      typeof search.token === "string" &&
      search.token.length <= 2048 &&
      !("email" in search || "userId" in search)
        ? search.token
        : undefined,
    error: search.error === "server-error" ? "server-error" : undefined,
    success: String(search.success) === "true" ? "true" : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => deps,
  headers: () => ({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  }),
  head: () => metadataHead({ title: "Unsubscribe | Rebuzzle" }),
  component: Page,
});
