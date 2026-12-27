import { createFileRoute } from "@tanstack/react-router";
import sitemap from "@/server/seo/sitemap";

const escapeXml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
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
