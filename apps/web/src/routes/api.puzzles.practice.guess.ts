import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/puzzles/practice/guess")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/puzzles/practice/guess/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
