import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/users")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/users/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
