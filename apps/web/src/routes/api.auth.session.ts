import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/auth/session")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/auth/session/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
