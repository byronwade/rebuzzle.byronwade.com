import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/achievements/page"));
export const Route = createFileRoute("/achievements")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Achievements | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
