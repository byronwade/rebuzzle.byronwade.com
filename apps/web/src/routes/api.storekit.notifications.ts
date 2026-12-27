import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/storekit/notifications")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/storekit/notifications/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
