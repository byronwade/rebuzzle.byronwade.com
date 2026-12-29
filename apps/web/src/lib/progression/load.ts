import { db } from "@/db";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { loadJourney } from "@/lib/journey-history";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { resolveRequestTimeZone } from "@/lib/timezone";
import { evaluateProgression } from "./engine";
import { syncProgression } from "./service";
import type { ProgressionSnapshot } from "./types";

/** Reads everything a player has finished, up to their own today, and counts it. */
export async function loadProgression(userId: string) {
  const [timeZone, journey, unfinished, stats, unlocks] = await Promise.all([
    resolveRequestTimeZone().then((zone) => resolveStableJourneyTimeZone(userId, zone)),
    loadJourney(userId),
    db.puzzleAttemptOps.listUnfinishedDailies(userId),
    db.userStatsOps.findByUserId(userId),
    db.userAchievementOps.findByUser(userId),
  ]);
  const now = new Date();
  const asOfPuzzleDate = getLocalPuzzleDate(now, timeZone);
  const entries = journey.filter(({ puzzleDate }) => puzzleDate <= asOfPuzzleDate);
  const progression = await syncProgression({
    userId,
    entries,
    unfinished,
    stats,
    unlocks,
    asOfPuzzleDate,
    now,
  });
  return { asOfPuzzleDate, entries, progression };
}

/** Every medal and rank with nothing earned, for a visitor who has no account yet. */
export function blankProgression(): ProgressionSnapshot {
  const now = new Date();
  return evaluateProgression({
    entries: [],
    unfinished: [],
    asOfPuzzleDate: getLocalPuzzleDate(now),
    currentStreak: 0,
    bestStreak: 0,
    held: new Map(),
    carryXP: 0,
    seenAt: now,
    now,
  }).snapshot;
}
