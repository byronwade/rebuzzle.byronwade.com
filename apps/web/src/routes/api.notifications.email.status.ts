import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/notifications/email/status")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/email/status/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
