import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/forgot-password/page";

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Forgot Password | Rebuzzle" }),
  component: Page,
});
