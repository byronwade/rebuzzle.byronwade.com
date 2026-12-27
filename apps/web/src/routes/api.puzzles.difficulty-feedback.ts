import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/difficulty-feedback")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/difficulty-feedback/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
