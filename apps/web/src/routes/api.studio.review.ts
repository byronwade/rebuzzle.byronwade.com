import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/studio/review")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/studio/review/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
