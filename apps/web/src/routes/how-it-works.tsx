import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/how-it-works/page"));
export const Route = createFileRoute("/how-it-works")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["how-it-works.tsx"]),
  component: function RoutePage() {
    return <Page />;
  },
});
