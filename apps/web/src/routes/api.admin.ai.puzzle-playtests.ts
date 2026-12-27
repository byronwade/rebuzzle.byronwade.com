import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/puzzle-playtests")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/puzzle-playtests/route");
        return invokeHandler(api.GET, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/puzzle-playtests/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
