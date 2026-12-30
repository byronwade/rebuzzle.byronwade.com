import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/blog_/$slug_/opengraph-image")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { openGraph } = await import("@/server/seo/open-graph");
        return openGraph(params.slug);
      },
    },
  },
});
