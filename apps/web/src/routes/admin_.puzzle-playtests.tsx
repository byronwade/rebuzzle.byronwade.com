import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { metadataHead } from "@/lib/seo/types";
import AdminLayout from "@/pages/(admin)/layout";

const Page = lazy(() => import("@/pages/(admin)/admin/puzzle-playtests/page"));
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
