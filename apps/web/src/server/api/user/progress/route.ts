import { db } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { addCalendarDays } from "@/lib/game/daily-lock";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import type { JourneyEntry } from "@/lib/journey-history";
import { loadProgression } from "@/lib/progression/load";
import type { ProgressionSnapshot } from "@/lib/progression/types";

const WEEKLY_TRAIL_GOAL_DAYS = 3;
const WEEKLY_TRAIL_BONUS_XP = 50;

const respond = (body: unknown, status = 200) =>
  HttpResponse.json(body, {
    status,
    headers: { "Cache-Control": buildCacheControl({ private: true }) },
  });

function weekBounds(asOfPuzzleDate: string): { start: string; end: string } {
  const [year, month, day] = asOfPuzzleDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;
  const start = addCalendarDays(asOfPuzzleDate, -daysSinceMonday);
  return { start, end: addCalendarDays(start, 6) };
}

/** Builds before the medal system show only this, so its shape can't change. */
function summarize(
  entries: readonly JourneyEntry[],
  completedThisWeek: number,
  { total, level, intoLevel }: ProgressionSnapshot["xp"]
) {
  const finishes = entries.length;
  const solves = entries.filter((entry) => entry.outcome === "solved");
  const firstGuessSolves = solves.filter((entry) => entry.attempts === 1).length;
  const unassistedSolves = solves.filter((entry) => entry.hintCount === 0).length;
  const badges: string[] = [];
  if (finishes >= 1) badges.push("first-finish");
  if (firstGuessSolves >= 1) badges.push("first-guess-solve");
  if (unassistedSolves >= 3) badges.push("three-unassisted-solves");
  if (finishes >= 7) badges.push("seven-finishes");

  return {
    totalXP: total,
    level,
    xpIntoLevel: intoLevel,
    finishes,
    solves: solves.length,
    firstGuessSolves,
    unassistedSolves,
    completedThisWeek,
    badges,
  };
}

export async function GET(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request);
    const user = auth && (await db.userOps.findById(auth.userId));
    if (!user) return respond({ success: false, error: "Unauthorized" }, 401);

    const { asOfPuzzleDate, entries, progression } = await loadProgression(user.id);
    const { start: currentWeekStart, end: currentWeekEnd } = weekBounds(asOfPuzzleDate);
    const completedThisWeek = entries.filter(
      ({ puzzleDate }) => puzzleDate >= currentWeekStart
    ).length;

    return respond({
      asOfPuzzleDate,
      currentWeekStart,
      currentWeekEnd,
      summary: summarize(entries, completedThisWeek, progression.xp),
      weeklyTrailReward: {
        weekStart: currentWeekStart,
        bonusXP: WEEKLY_TRAIL_BONUS_XP,
        earned: completedThisWeek >= WEEKLY_TRAIL_GOAL_DAYS,
      },
      recentEntries: entries.slice(0, completedThisWeek + 35),
      backfill: { status: "complete" },
      progression,
    });
  } catch (error) {
    console.error("Failed to fetch Journey progress:", error);
    return respond({ success: false, error: "Failed to fetch Journey progress" }, 500);
  }
}

/** Records how far a player has been shown, so no reward is ever announced twice. */
export async function PATCH(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request);
    if (!auth) return respond({ success: false, error: "Unauthorized" }, 401);

    const body: { seenThrough?: unknown } | null = await request.json().catch(() => null);
    const seenThrough =
      typeof body?.seenThrough === "string" ? Date.parse(body.seenThrough) : Number.NaN;
    if (Number.isNaN(seenThrough)) {
      return respond({ success: false, error: "seenThrough must be a date" }, 400);
    }

    await db.userStatsOps.markProgressSeen(
      auth.userId,
      new Date(Math.min(seenThrough, Date.now()))
    );
    return respond({ success: true });
  } catch (error) {
    console.error("Failed to record seen progress:", error);
    return respond({ success: false, error: "Failed to record seen progress" }, 500);
  }
}
