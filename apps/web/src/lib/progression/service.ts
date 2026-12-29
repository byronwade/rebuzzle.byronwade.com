import { db } from "@/db";
import type { UserAchievement, UserStats } from "@/db/models";
import { resolveCurrentStreak } from "@/lib/game/retention-stats";
import { evaluateProgression, type ProgressEntry } from "./engine";
import { xpForLevel } from "./levels";
import type { ProgressionSnapshot } from "./types";

/**
 * Works out a player's level, medals and goals, and stores what is new.
 *
 * `entries` has to be the whole history. Counting a partial one would announce
 * old medals as new when the rest arrived.
 */
export async function syncProgression({
  userId,
  entries,
  unfinished,
  stats,
  unlocks,
  asOfPuzzleDate,
  now,
}: {
  userId: string;
  entries: readonly ProgressEntry[];
  unfinished: readonly string[];
  stats: UserStats | null;
  unlocks: readonly UserAchievement[];
  asOfPuzzleDate: string;
  now: Date;
}): Promise<ProgressionSnapshot> {
  const held = new Map(unlocks.map(({ achievementId, unlockedAt }) => [achievementId, unlockedAt]));
  // Someone on their first puzzle has no past to be welcomed for: all of it is news.
  const isNew = !stats?.progressSeenAt && held.size === 0 && entries.length <= 1;
  const seenAt = isNew ? new Date(0) : (stats?.progressSeenAt ?? null);
  const evaluate = (carryXP: number) =>
    evaluateProgression({
      entries,
      unfinished,
      asOfPuzzleDate,
      currentStreak: stats ? resolveCurrentStreak(stats, now) : 0,
      bestStreak: stats?.maxStreak ?? 0,
      held,
      carryXP,
      seenAt,
      now,
    });

  let carryXP = stats?.xpCarry ?? 0;
  let result = evaluate(carryXP);
  // Levels used to come from leaderboard points. If the first count under the
  // new rules would take a level away, top it up.
  if (stats && stats.xp === undefined) {
    carryXP = Math.max(0, xpForLevel(stats.level || 1) - result.snapshot.xp.total);
    if (carryXP > 0) result = evaluate(carryXP);
  }

  const { total, level } = result.snapshot.xp;
  try {
    await Promise.all([
      db.userAchievementOps.recordUnlocks(userId, result.earned),
      stats && (stats.xp !== total || stats.level !== level)
        ? db.userStatsOps.updateStats(userId, { xp: total, level, xpCarry: carryXP })
        : undefined,
      stats && isNew ? db.userStatsOps.markProgressSeen(userId, new Date(0)) : undefined,
    ]);
  } catch (error) {
    // The next read counts the same history again, so nothing is lost.
    console.error("[progression] Could not store progress:", error);
  }
  return result.snapshot;
}
