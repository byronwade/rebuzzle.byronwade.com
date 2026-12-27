import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/.well-known/apple-app-site-association")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/server/.well-known/apple-app-site-association/route");
        return invokeHandler(api.GET, request, params);
      },
    },
  },
});
