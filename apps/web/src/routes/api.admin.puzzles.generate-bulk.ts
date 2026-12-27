import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/puzzles/generate-bulk")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/puzzles/generate-bulk/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
