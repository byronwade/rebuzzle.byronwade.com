import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/native/analytics")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/native/analytics/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
