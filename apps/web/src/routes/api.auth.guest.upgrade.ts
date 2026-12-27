import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/auth/guest/upgrade")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/auth/guest/upgrade/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
