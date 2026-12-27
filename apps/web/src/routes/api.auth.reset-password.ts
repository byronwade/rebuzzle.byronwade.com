import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/auth/reset-password")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/auth/reset-password/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
