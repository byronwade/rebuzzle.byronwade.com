import { createFileRoute } from "@tanstack/react-router";
import { metadataHead } from "@/lib/seo/types";
import Page from "@/pages/(admin)/admin/benchmark-review/page";
import AdminLayout from "@/pages/(admin)/layout";

export const Route = createFileRoute("/admin_/benchmark-review")({
  validateSearch: (search: Record<string, unknown>) => search as Record<string, string>,
  head: () => metadataHead({ title: "Admin Benchmark Review | Rebuzzle" }),
  component: function RoutePage() {
    return (
      <AdminLayout>
        <Page />
      </AdminLayout>
    );
  },
});
