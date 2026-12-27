import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/forgot-password/page"));
export const Route = createFileRoute("/forgot-password")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Forgot Password | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
