import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";
import AdminLayout from "@/pages/(admin)/layout";

const Page = lazy(() => import("@/pages/(admin)/admin/icon-recognition/page"));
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
