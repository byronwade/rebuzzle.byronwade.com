import { createFileRoute } from "@tanstack/react-router";
import { escapeXml } from "@/server/seo/escape-xml";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { default: sitemap } = await import("@/server/seo/sitemap");
        const data = await sitemap();
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${data.map((item) => `<url><loc>${escapeXml(item.url)}</loc>${item.lastModified ? `<lastmod>${new Date(item.lastModified).toISOString()}</lastmod>` : ""}${item.changeFrequency ? `<changefreq>${item.changeFrequency}</changefreq>` : ""}${item.priority !== undefined ? `<priority>${item.priority}</priority>` : ""}</url>`).join("")}</urlset>`,
          {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=300",
            },
          }
        );
      },
    },
  },
});
