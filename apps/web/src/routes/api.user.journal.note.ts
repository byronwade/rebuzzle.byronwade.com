import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/journal/note")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const api = await import("@/server/api/user/journal/note/route");
        return invokeHandler(api.PUT, request, params);
      },
    },
  },
});
