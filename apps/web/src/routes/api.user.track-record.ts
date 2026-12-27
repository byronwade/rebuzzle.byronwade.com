import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/track-record")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/user/track-record/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
