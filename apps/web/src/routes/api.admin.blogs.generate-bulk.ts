import { createFileRoute } from "@tanstack/react-router";
import { invokeHandler } from "@/server/invoke-handler";

export const Route = createFileRoute("/api/admin/blogs/generate-bulk")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const api = await import("@/server/api/admin/blogs/generate-bulk/route");
        return invokeHandler(api.POST, request, params);
      },
    },
  },
});
