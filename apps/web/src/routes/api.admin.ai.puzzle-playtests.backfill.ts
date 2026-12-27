import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/ai/puzzle-playtests/backfill")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/ai/puzzle-playtests/backfill/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
