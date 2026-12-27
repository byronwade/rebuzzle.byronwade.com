import { createFileRoute } from "@tanstack/react-router";
import robots from "@/server/seo/robots";
export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () => {
        const data = robots();
        return new Response(
          `${data.rules
            .map(
              (rule) =>
                `User-agent: ${rule.userAgent}\nAllow: ${rule.allow}\n${rule.disallow?.map((path) => `Disallow: ${path}`).join("\n")}`
            )
            .join("\n")}\nSitemap: ${data.sitemap}\n`,
          {
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "public, max-age=3600",
            },
          }
        );
      },
    },
  },
});
