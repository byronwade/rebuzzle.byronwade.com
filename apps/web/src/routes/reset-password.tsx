import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/reset-password/page";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Reset Password | Rebuzzle" }),
  component: Page,
});
