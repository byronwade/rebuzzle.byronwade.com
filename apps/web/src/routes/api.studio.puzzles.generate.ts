import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/studio/puzzles/generate")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/studio/puzzles/generate/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
