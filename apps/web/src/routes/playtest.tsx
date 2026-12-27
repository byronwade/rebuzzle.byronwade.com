import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/playtest/page"));
export const Route = createFileRoute("/playtest")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Playtest | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
