import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/analytics/events")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/analytics/events/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
