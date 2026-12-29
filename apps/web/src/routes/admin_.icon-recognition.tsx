import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/(admin)/admin/icon-recognition/page";
import AdminLayout from "@/pages/(admin)/layout";

export const Route = createFileRoute("/admin_/icon-recognition")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Admin Icon Recognition | Rebuzzle" }),
  component: function RoutePage() {
    return (
      <AdminLayout>
        <Page />
      </AdminLayout>
    );
  },
});
