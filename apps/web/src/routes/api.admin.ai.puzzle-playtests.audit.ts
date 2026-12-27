import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/puzzle-playtests/audit")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/puzzle-playtests/audit/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
