import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/completion")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/completion/route");
        return invokeHandler(api.POST, request, params);
      },
      OPTIONS: async ({ request, params }) => {
        const api = await import("@/server/api/completion/route");
        return invokeHandler(api.OPTIONS, request, params);
      },
    },
  },
});
