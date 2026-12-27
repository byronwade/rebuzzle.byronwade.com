import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/blog/send-notification")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/blog/send-notification/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
