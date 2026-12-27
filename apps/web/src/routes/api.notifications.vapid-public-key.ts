import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/notifications/vapid-public-key")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/vapid-public-key/route");
        return invokeHandler(api.GET, request, params);
      },
      OPTIONS: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/vapid-public-key/route");
        return invokeHandler(api.OPTIONS, request, params);
      },
    },
  },
});
