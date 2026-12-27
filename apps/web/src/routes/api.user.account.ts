import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/user/account")({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        const api = await import("@/server/api/user/account/route");
        return invokeHandler(api.DELETE, request, params);
      },
    },
  },
});
