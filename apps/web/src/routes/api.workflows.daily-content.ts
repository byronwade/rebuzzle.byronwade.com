import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/workflows/daily-content")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/workflows/daily-content/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
