import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/native-funnel")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/admin/native-funnel/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
