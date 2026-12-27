import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/practice/sample")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/practice/sample/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
