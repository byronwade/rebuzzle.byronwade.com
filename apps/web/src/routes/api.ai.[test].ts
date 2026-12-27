import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/ai/test")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/ai/test/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
