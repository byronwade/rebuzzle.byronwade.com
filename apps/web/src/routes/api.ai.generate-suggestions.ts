import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/ai/generate-suggestions")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/ai/generate-suggestions/route");
        return invokeHandler(api.POST, request, params);
      },
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/ai/generate-suggestions/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
