import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/you/page";

export const Route = createFileRoute("/you")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () =>
    metadataHead({
      title: "You | Rebuzzle",
      description:
        "Manage your Rebuzzle account, Rebuzzle Plus sync, daily reminders, appearance, sound, haptics, and privacy.",
    }),
  component: Page,
});
