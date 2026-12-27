import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/update-stats")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/user/update-stats/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
