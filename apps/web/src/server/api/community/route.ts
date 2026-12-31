import { toPublicVisual } from "@/lib/game/public-visual";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { listRecentCommunityPuzzles } from "@/lib/ugc/submissions";

/** GET /api/community — public gallery of approved and featured community boards. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const parsedLimit = Number.parseInt(searchParams.get("limit") || "36", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 60) : 36;

    const rows = await listRecentCommunityPuzzles(limit);
    const puzzles = rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title || null,
      username: row.username,
      status: row.status,
      rebusPuzzle: row.rebusPuzzle,
      visual: toPublicVisual(row.visual),
      techniqueId: row.techniqueId,
      difficulty: row.difficulty,
    }));

    return HttpResponse.json(
      { success: true, puzzles },
      {
        headers: {
          "Cache-Control": buildCacheControl({
            public: true,
            maxAge: 30,
            sMaxAge: 60,
            staleWhileRevalidate: 120,
          }),
        },
      }
    );
  } catch (error) {
    console.error("Community list error:", error);
    return HttpResponse.json(
      { success: false, error: "Failed to load community puzzles" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
