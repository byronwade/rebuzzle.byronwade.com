import { createFileRoute } from "@tanstack/react-router";
import { openGraph } from "@/server/seo/open-graph";
export const Route = createFileRoute("/opengraph-image")({
  server: { handlers: { GET: () => openGraph() } },
});
