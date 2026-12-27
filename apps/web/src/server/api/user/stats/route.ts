import { getUserRank, getUserWithStats } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedUserId = searchParams.get("userId");
    const timeframe = (searchParams.get("timeframe") || "today") as
      | "today"
      | "week"
      | "month"
      | "allTime";

    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return HttpResponse.json(
        { error: "Unauthorized" },
        {
          status: 401,
          headers: {
            "Cache-Control": buildCacheControl({
              private: true,
            }),
          },
        }
      );
    }

    // Cookie identity wins; optional userId must match (no IDOR)
    if (requestedUserId && requestedUserId !== authUser.userId) {
      return HttpResponse.json(
        { error: "Unauthorized" },
        {
          status: 401,
          headers: {
            "Cache-Control": buildCacheControl({
              private: true,
            }),
          },
        }
      );
    }

    const userId = authUser.userId;
    const includeRank = searchParams.get("includeRank") === "true";
    const { user, stats } = await getUserWithStats(userId);
    // Rank uses countDocuments over userStats — skip unless the UI needs it
    // (leaderboard / profile). Play mount only needs streak/points.
    const rank = includeRank ? await getUserRank(userId, timeframe) : null;

    if (!user) {
      return HttpResponse.json(
        { error: "User not found" },
        {
          status: 404,
          headers: {
            "Cache-Control": buildCacheControl({
              private: true,
            }),
          },
        }
      );
    }

    return HttpResponse.json(
      {
        success: true,
        user,
        stats,
        rank,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("Failed to fetch user stats:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to fetch user stats",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
