import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/rating")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/rating/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
