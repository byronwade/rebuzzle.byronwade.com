import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/feed.xml")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/feed.xml/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
