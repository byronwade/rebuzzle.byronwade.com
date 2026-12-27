import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/blogs")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/route");
        return invokeHandler(api.GET, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
