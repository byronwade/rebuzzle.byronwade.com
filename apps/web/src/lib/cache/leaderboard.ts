import { analyticsQueries } from "@/db/analytics-ops";
import { getLeaderboard, getStreakLeaderboard } from "@/lib/auth";
import { cachedPublicData } from "@/server/cache";

export type LeaderboardTimeframe = "today" | "week" | "month" | "allTime";
export type LeaderboardSortBy = "points" | "streak";

/**
 * Cached leaderboard data shared by the page and API route.
 */
async function getCachedLeaderboardDataUncached(
  limit: number,
  timeframe: LeaderboardTimeframe,
  sortBy: LeaderboardSortBy
) {
  if (sortBy === "streak") {
    return getStreakLeaderboard(limit);
  }

  const leaderboard = await getLeaderboard(limit, timeframe);

  if (timeframe !== "allTime" && leaderboard.length > 0) {
    try {
      const completionData = await analyticsQueries.getLeaderboardByTimeframe(
        timeframe as "today" | "week" | "month",
        limit
      );
      const completionMap = new Map(
        completionData.map((entry) => [entry.userId, entry.completionRate])
      );

      for (const entry of leaderboard) {
        const completionRate = completionMap.get(entry.user.id);
        if (completionRate !== undefined) {
          entry.stats = {
            ...entry.stats,
            completionRate,
          } as typeof entry.stats & { completionRate: number };
        }
      }
    } catch (error) {
      console.error("Error fetching completion rates:", error);
    }
  }

  return leaderboard;
}

export async function getCachedLeaderboardData(
  limit: number,
  timeframe: LeaderboardTimeframe,
  sortBy: LeaderboardSortBy
) {
  return cachedPublicData(`leaderboard:${limit}:${timeframe}:${sortBy}`, 30, ["leaderboard"], () =>
    getCachedLeaderboardDataUncached(limit, timeframe, sortBy)
  );
}
