import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/settings/page"));
export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Settings | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
