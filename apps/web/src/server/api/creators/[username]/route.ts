import { db } from "@/db";
import { toPublicVisual } from "@/lib/game/public-visual";
import { resolveCurrentStreak } from "@/lib/game/retention-stats";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { communityPuzzlePath, profilePathForUsername } from "@/lib/ugc/slug";
import { listPublicCreatorPuzzles } from "@/lib/ugc/submissions";

type Params = { params: Promise<{ username: string }> };

/** GET /api/creators/[username] — public creator card + approved puzzles. */
export async function GET(_request: Request, { params }: Params) {
  const { username: raw } = await params;
  const username = decodeURIComponent(raw || "").trim();
  if (!username || username.length > 40) {
    return HttpResponse.json({ error: "Invalid username" }, { status: 400 });
  }

  const user = await db.userOps.findByUsername(username);
  if (!user || user.isGuest) {
    return HttpResponse.json({ error: "Creator not found" }, { status: 404 });
  }

  const [stats, puzzles] = await Promise.all([
    db.userStatsOps.findByUserId(user.id),
    listPublicCreatorPuzzles(user.username, 48),
  ]);

  return HttpResponse.json(
    {
      creator: {
        username: user.username,
        profilePath: profilePathForUsername(user.username),
        createdAt: user.createdAt,
        avatarColorIndex: user.avatarColorIndex,
        avatarCustomInitials: user.avatarCustomInitials,
        stats: {
          points: stats?.points ?? 0,
          streak: stats ? resolveCurrentStreak(stats) : 0,
          maxStreak: stats?.maxStreak ?? 0,
          wins: stats?.wins ?? 0,
          totalGames: stats?.totalGames ?? 0,
          level: stats?.level ?? 1,
          puzzlesCreated: puzzles.length,
          puzzlesFeatured: puzzles.filter((row) => row.status === "featured").length,
        },
      },
      puzzles: puzzles.map((row) => ({
        id: row.id,
        slug: row.slug,
        path: communityPuzzlePath(row.slug),
        // Never fall back to the answer: these puzzles are playable for points.
        title: row.title || null,
        rebusPuzzle: row.rebusPuzzle,
        visual: toPublicVisual(row.visual),
        techniqueId: row.techniqueId,
        difficulty: row.difficulty,
        status: row.status,
        featuredOn: row.featuredOn,
        puzzleId: row.puzzleId,
        updatedAt: row.updatedAt,
      })),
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
}
