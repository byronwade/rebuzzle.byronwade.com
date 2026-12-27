import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/auth/login")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/auth/login/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
