import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/notifications/in-app")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/in-app/route");
        return invokeHandler(api.GET, request, params);
      },
      PATCH: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/in-app/route");
        return invokeHandler(api.PATCH, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/in-app/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
