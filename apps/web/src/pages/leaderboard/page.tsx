import { Suspense } from "react";
import { LeaderboardPageSkeleton } from "@/components/page-skeletons";
import { usePageData } from "@/lib/page-data";
import type { leaderboardData } from "@/server/page-data";
import LeaderboardClient from "./leaderboard-client";

function LeaderboardContent() {
  const { leaderboard } = usePageData<Awaited<ReturnType<typeof leaderboardData>>>();

  return (
    <LeaderboardClient
      initialLeaderboard={leaderboard.map((entry) => ({
        rank: entry.rank,
        user: {
          id: entry.user.id,
          username: entry.user.username,
        },
        stats: {
          points: entry.stats.points,
          streak: entry.stats.streak,
          totalGames: entry.stats.totalGames,
          wins: entry.stats.wins,
          level: entry.stats.level,
          dailyChallengeStreak: entry.stats.dailyChallengeStreak,
          completionRate: (entry.stats as { completionRate?: number }).completionRate,
        },
      }))}
    />
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={<LeaderboardPageSkeleton />}>
      <LeaderboardContent />
    </Suspense>
  );
}
