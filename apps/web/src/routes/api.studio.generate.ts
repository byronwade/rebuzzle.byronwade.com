import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/studio/generate")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/studio/generate/route");
        return invokeHandler(api.GET, request, params);
      },
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/studio/generate/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
