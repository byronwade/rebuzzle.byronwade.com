import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { PAGE_METADATA } from "@/lib/page-metadata";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/dev/visual-lab/page"));
export const Route = createFileRoute("/dev_/visual-lab")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead(PAGE_METADATA["dev_.visual-lab.tsx"]),
  component: function RoutePage() {
    return <Page />;
  },
});
