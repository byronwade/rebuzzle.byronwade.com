import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/dev/session")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/dev/session/route");
        return invokeHandler(api.GET, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/dev/session/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
