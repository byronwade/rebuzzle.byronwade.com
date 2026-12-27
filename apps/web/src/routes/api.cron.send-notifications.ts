import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/cron/send-notifications")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/cron/send-notifications/route");
        return invokeHandler(api.GET, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/cron/send-notifications/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
