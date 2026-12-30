import { toPublicVisual } from "@/lib/game/public-visual";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { findSubmissionBySlug } from "@/lib/ugc/submissions";

type Params = { params: Promise<{ slug: string }> };

/** GET /api/community/puzzles/[slug] — answer-blind playable community board metadata. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const { slug: raw } = await params;
    const slug = decodeURIComponent(raw || "").trim();
    if (!slug || slug.length > 120) {
      return HttpResponse.json(
        { success: false, error: "Invalid puzzle slug" },
        { status: 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const found = await findSubmissionBySlug(slug);
    if (!found || !["approved", "featured"].includes(found.status) || !found.puzzleId) {
      return HttpResponse.json(
        { success: false, error: "Community puzzle not found" },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    // Never serialize answers, moderation notes, or private submission fields.
    return HttpResponse.json(
      {
        success: true,
        submission: {
          title: found.title || null,
          username: found.username,
          slug: found.slug,
          status: found.status,
          puzzleId: found.puzzleId,
          rebusPuzzle: found.rebusPuzzle,
          visual: toPublicVisual(found.visual),
          hints: Array.isArray(found.hints) ? found.hints : [],
          techniqueId: found.techniqueId,
          difficulty: found.difficulty,
        },
      },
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
    console.error("Community puzzle fetch error:", error);
    return HttpResponse.json(
      { success: false, error: "Failed to load community puzzle" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
