import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/ai/metrics")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/ai/metrics/route");
        return invokeHandler(api.GET, request, params);
      },
      DELETE: async ({ request, params }) => {
        const api = await import("@/server/api/ai/metrics/route");
        return invokeHandler(api.DELETE, request, params);
      },
    },
  },
});
