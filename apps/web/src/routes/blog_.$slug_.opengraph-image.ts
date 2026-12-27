import { createFileRoute } from "@tanstack/react-router";
import { openGraph } from "@/server/seo/open-graph";
export const Route = createFileRoute("/blog_/$slug_/opengraph-image")({
  server: { handlers: { GET: ({ params }) => openGraph(params.slug) } },
});
