import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/blogs/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/[id]/route");
        return invokeHandler(api.GET, request, params);
      },
      PATCH: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/[id]/route");
        return invokeHandler(api.PATCH, request, params);
      },
      DELETE: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/[id]/route");
        return invokeHandler(api.DELETE, request, params);
      },
    },
  },
});
