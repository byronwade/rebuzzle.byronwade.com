import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/signup/page"));
export const Route = createFileRoute("/signup")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Signup | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
