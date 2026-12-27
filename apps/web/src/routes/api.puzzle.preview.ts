import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzle/preview")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/puzzle/preview/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
