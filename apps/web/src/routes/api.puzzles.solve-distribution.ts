import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/solve-distribution")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/solve-distribution/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
