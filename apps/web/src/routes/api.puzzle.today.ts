import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzle/today")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/puzzle/today/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
