import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/auth/change-password")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/auth/change-password/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
