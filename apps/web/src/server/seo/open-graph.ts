import { fetchBlogPost } from "@/server/actions/blogActions";
import image from "@/server/images";

const escapeXml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function openGraph(slug?: string) {
  const post = slug ? await fetchBlogPost(slug) : null;
  if (slug && !post) return new Response("Post not found", { status: 404 });
  const title = post?.title ?? "A little puzzle. A daily spark.";
  const lines = title.match(/.{1,35}(?:\s|$)/g) ?? [title.slice(0, 35)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f7f4ee"/><text x="80" y="100" font-family="Inter" font-size="30" fill="#201b14">REBUZZLE</text>${lines
    .slice(0, 3)
    .map(
      (line, i) =>
        `<text x="80" y="${230 + i * 75}" font-family="Inter" font-size="58" font-weight="600" fill="#201b14">${escapeXml(line.trim())}</text>`
    )
    .join(
      ""
    )}<text x="80" y="550" font-family="Inter" font-size="24" fill="#6a6358">${escapeXml(post ? "Puzzle solutions, strategies and the reasoning behind each board." : "Daily rebus puzzles. Free to play.")}</text></svg>`;
  const png = await image(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
  });
}
