import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/(admin)/admin/generated-assets/page";
import AdminLayout from "@/pages/(admin)/layout";

export const Route = createFileRoute("/admin_/generated-assets")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Admin Generated Assets | Rebuzzle" }),
  component: function RoutePage() {
    return (
      <AdminLayout>
        <Page />
      </AdminLayout>
    );
  },
});
