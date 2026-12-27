import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/analytics/metrics")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/analytics/metrics/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
