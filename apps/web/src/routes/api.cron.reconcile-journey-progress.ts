import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/cron/reconcile-journey-progress")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/cron/reconcile-journey-progress/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
