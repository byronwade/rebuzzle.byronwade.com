import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/notifications/email/subscribe")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/notifications/email/subscribe/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
