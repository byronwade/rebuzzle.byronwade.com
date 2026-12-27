import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/privacy/page"));
export const Route = createFileRoute("/privacy")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["privacy.tsx"]),
  component: function RoutePage() {
    return <Page />;
  },
});
