import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/profile")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/user/profile/route");
        return invokeHandler(api.GET, request, params);
      },
      PATCH: async ({ request, params }) => {
        const api = await import("@/server/api/user/profile/route");
        return invokeHandler(api.PATCH, request, params);
      },
    },
  },
});
