import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/decisions/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/decisions/[id]/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
