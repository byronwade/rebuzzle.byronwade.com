import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/cron/generate-blog")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/cron/generate-blog/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
