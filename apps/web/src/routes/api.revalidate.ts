import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/revalidate")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/revalidate/route");
        return invokeHandler(api.POST, request, params);
      },
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/revalidate/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
