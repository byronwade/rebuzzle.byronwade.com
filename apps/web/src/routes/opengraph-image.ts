import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/opengraph-image")({
  server: {
    handlers: {
      GET: async () => {
        const { openGraph } = await import("@/server/seo/open-graph");
        return openGraph();
      },
    },
  },
});
