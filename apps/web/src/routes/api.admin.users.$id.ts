import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/users/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/users/[id]/route");
        return invokeHandler(api.GET, request, params);
      },
      DELETE: async ({ request, params }) => {
        const api = await import("@/server/api/admin/users/[id]/route");
        return invokeHandler(api.DELETE, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/users/[id]/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
