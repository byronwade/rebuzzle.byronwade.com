import { fetchBlogPost } from "@/server/actions/blogActions";
import image from "@/server/images";

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const EVE_OG_MARK = `<g transform="translate(76 62) scale(1.45) rotate(-6 20 20)"><rect width="33" height="32" x="2" y="7" fill="#142976" rx="10"/><rect width="33" height="32" x="2" y="5" fill="#264fc5" rx="10"/><path stroke="#fff" stroke-linecap="round" stroke-width="4" d="M13 16v3m11-3v3"/><path stroke="#fff" stroke-linecap="round" stroke-width="2.8" d="M13 26Q18.5 31.5 24 26"/><path fill="#ffc73d" stroke="#191e32" stroke-linejoin="round" d="M33 .5 35 5 40 7 35 9 33 14 31 9 26 7 31 5Z"/></g>`;

export async function openGraph(slug?: string) {
  const post = slug ? await fetchBlogPost(slug) : null;
  if (slug && !post) return new Response("Post not found", { status: 404 });
  const title = post?.title ?? "A little puzzle. A daily spark.";
  const lines = title.match(/.{1,35}(?:\s|$)/g) ?? [title.slice(0, 35)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f7f4ee"/><rect y="618" width="1200" height="12" fill="#264fc5"/>${EVE_OG_MARK}<text x="150" y="106" font-family="Inter" font-size="34" font-weight="700" letter-spacing="-1" fill="#201b14">Rebuzzle</text>${lines
    .slice(0, 3)
    .map(
      (line, i) =>
        `<text x="80" y="${236 + i * 75}" font-family="Inter" font-size="58" font-weight="600" fill="#201b14">${escapeXml(line.trim())}</text>`
    )
    .join(
      ""
    )}<text x="80" y="550" font-family="Inter" font-size="24" fill="#6a6358">${escapeXml(post ? "Puzzle solutions, strategies and the reasoning behind each board." : "Daily rebus puzzles. Free to play.")}</text></svg>`;
  const png = await image(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
  });
}
