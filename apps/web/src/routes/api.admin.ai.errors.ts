import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/errors")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/errors/route");
        return invokeHandler(api.GET, request, params);
      },
      PATCH: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/errors/route");
        return invokeHandler(api.PATCH, request, params);
      },
    },
  },
});
