import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/community/puzzles/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/community/puzzles/[slug]/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
