import { db } from "@/db";
import type { DailyProgress, NewDailyProgress } from "@/db/models";
import { getDailyProgressBackfillStatus } from "@/lib/daily-progress-backfill-status";
import { isValidIanaTimeZone } from "@/lib/game/daily-lock";
import { after } from "@/server/request-scope";

/** One finished daily puzzle, as the Journey shows it. */
export type JourneyEntry = Omit<NewDailyProgress, "userId">;

function isPuzzleDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readEntry(row: unknown): JourneyEntry | null {
  if (!row || typeof row !== "object") return null;
  const value = row as Partial<DailyProgress>;
  const { outcome, playMode } = value;
  if (outcome !== "solved" && outcome !== "failed") return null;
  if (playMode !== undefined && playMode !== "extended") return null;
  const validAttempts =
    playMode === "extended"
      ? Number.isInteger(value.attempts) && value.attempts! >= 1
      : outcome === "solved"
        ? Number.isInteger(value.attempts) && value.attempts! >= 1 && value.attempts! <= 3
        : value.attempts === 3;
  if (
    !isPuzzleDate(value.puzzleDate) ||
    typeof value.puzzleId !== "string" ||
    value.puzzleId.length === 0 ||
    !validAttempts ||
    !(value.completedAt instanceof Date) ||
    !Number.isFinite(value.completedAt.getTime())
  ) {
    return null;
  }

  return {
    puzzleDate: value.puzzleDate,
    puzzleId: value.puzzleId,
    outcome,
    attempts: value.attempts!,
    hintCount: Number.isInteger(value.hintCount) && value.hintCount! >= 0 ? value.hintCount! : null,
    completedAt: value.completedAt,
    timeZone: isValidIanaTimeZone(value.timeZone ?? "") ? value.timeZone! : null,
    ...(playMode ? { playMode } : {}),
  };
}

/**
 * Every daily puzzle a player has finished, newest first.
 *
 * Journey rows are copies of final attempts. A copy can be missing because its
 * write failed, or because the puzzle was played before the Journey existed.
 * Gaps are filled from the attempts and stored after the response, so a player
 * never waits on a repair and never sees a partial history.
 */
export async function loadJourney(userId: string): Promise<JourneyEntry[]> {
  const [rows, finished, state] = await Promise.all([
    db.dailyProgressOps.listForUser(userId),
    db.puzzleAttemptOps.listFinishedDailies(userId),
    db.dailyProgressBackfillOps.findState(userId),
  ]);

  const byDate = new Map<string, JourneyEntry>();
  for (const row of rows) {
    const entry = readEntry(row);
    if (entry) byDate.set(entry.puzzleDate, entry);
  }
  const missing = finished.filter(({ puzzleDate }) => !byDate.has(puzzleDate));
  for (const row of missing) {
    const entry = readEntry(row);
    if (entry) byDate.set(entry.puzzleDate, entry);
  }

  // An import that never finished would keep the journal closed.
  const unfinished = state && getDailyProgressBackfillStatus(state, 0, 0) !== "complete";
  if (missing.length > 0 || unfinished) {
    after(async () => {
      await db.dailyProgressOps.putMany(missing);
      if (!unfinished) return;
      await db.dailyProgressBackfillOps.saveState({
        ...state,
        status: "complete",
        reconciliationProcessedGeneration: state.reconciliationGeneration,
        reconciliationProcessedAt: state.reconciliationRequestedAt,
        updatedAt: new Date(),
      });
    });
  }

  return [...byDate.values()].sort((a, b) => b.puzzleDate.localeCompare(a.puzzleDate));
}
