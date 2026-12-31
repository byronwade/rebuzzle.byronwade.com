import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/(admin)/admin/puzzle-playtests/page";
import AdminLayout from "@/pages/(admin)/layout";

export const Route = createFileRoute("/admin_/puzzle-playtests")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Admin Puzzle Playtests | Rebuzzle" }),
  component: function RoutePage() {
    return (
      <AdminLayout>
        <Page />
      </AdminLayout>
    );
  },
});
