import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";

const Page = lazy(() => import("@/pages/reset-password/page"));
export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Reset Password | Rebuzzle" }),
  component: function RoutePage() {
    return <Page />;
  },
});
