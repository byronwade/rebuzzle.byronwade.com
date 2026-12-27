import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/stats")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/user/stats/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
