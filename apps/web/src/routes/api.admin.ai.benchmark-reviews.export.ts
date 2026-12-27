import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/benchmark-reviews/export")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/benchmark-reviews/export/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
