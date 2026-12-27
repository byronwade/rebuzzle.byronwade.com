import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/benchmark-reviews/import")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/benchmark-reviews/import/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
