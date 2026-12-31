import type { LeaderboardTimeframe } from "@/db/operations";
import { getLeaderboard, getStreakLeaderboard } from "@/lib/auth";
import { cachedPublicData } from "@/server/cache";

export type LeaderboardSortBy = "points" | "streak";

/**
 * Cached leaderboard data shared by the page and API route.
 */
export async function getCachedLeaderboardData(
  limit: number,
  timeframe: LeaderboardTimeframe,
  sortBy: LeaderboardSortBy
) {
  return cachedPublicData(`leaderboard:${limit}:${timeframe}:${sortBy}`, 30, ["leaderboard"], () =>
    sortBy === "streak" ? getStreakLeaderboard(limit) : getLeaderboard(limit, timeframe)
  );
}
