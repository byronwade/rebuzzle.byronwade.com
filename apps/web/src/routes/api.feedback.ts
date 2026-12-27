import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/feedback")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/feedback/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
