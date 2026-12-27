import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/practice/reveal")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/practice/reveal/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
