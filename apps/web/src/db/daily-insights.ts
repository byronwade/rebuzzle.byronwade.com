import type { DailyPuzzleQualitySummary } from "./analytics-ops";
import type { Puzzle, PuzzleAttempt } from "./models";
import { getCollection } from "./mongodb";

const DAY = 86_400_000;
const DAILY = /^\d{4}-\d{2}-\d{2}$/;
const dayKey = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10);

// A daily for a particular publication key may still be open in UTC-12.
export function closedDayBoundary(now: Date): string {
  return dayKey(now.getTime() - DAY / 2);
}

export type DailyReturn = {
  day: 1 | 7 | 30;
  eligible: number;
  returned: number;
  rate: number | null;
};

/** First recorded daily guess in the last 90 complete days. One vote per identity
 * at each checkpoint, only once the entire target puzzle day has finished.
 * Guests who lose their identifier or change accounts cannot be linked here. */
export async function getDailyReturns(now = new Date()): Promise<DailyReturn[]> {
  const until = closedDayBoundary(now);
  const since = dayKey(Date.parse(until) - 90 * DAY);
  const attempts = getCollection<PuzzleAttempt>("puzzleAttempts");
  const rows = attempts.aggregate<{ days: string[] }>(
    [
      {
        $match: {
          userId: { $type: "string", $ne: "" },
          attemptType: { $ne: "finalization" },
          puzzleDate: { $gte: since, $lt: until, $regex: DAILY },
        },
      },
      { $group: { _id: "$userId", days: { $addToSet: "$puzzleDate" } } },
      // An index on (userId,puzzleDate,attemptedAt) lets each probe stop at one hit.
      {
        $lookup: {
          from: "puzzleAttempts",
          localField: "_id",
          foreignField: "userId",
          pipeline: [
            {
              $match: {
                puzzleDate: { $lt: since, $regex: DAILY },
                attemptType: { $ne: "finalization" },
              },
            },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: "prior",
        },
      },
      { $match: { "prior.0": { $exists: false } } },
      { $project: { _id: 0, days: 1 } },
    ],
    { maxTimeMS: 8000, allowDiskUse: true }
  );
  const result: DailyReturn[] = ([1, 7, 30] as const).map((day) => ({
    day,
    eligible: 0,
    returned: 0,
    rate: null,
  }));
  for await (const row of rows) {
    const days = new Set(
      row.days.filter(
        (d) =>
          DAILY.test(d) &&
          d >= since &&
          d < until &&
          Number.isFinite(Date.parse(d)) &&
          dayKey(Date.parse(d)) === d
      )
    );
    if (!days.size) continue;
    const first = Math.min(...Array.from(days, (d) => Date.parse(d)));
    for (const item of result) {
      const target = dayKey(first + item.day * DAY);
      if (target >= until) continue;
      item.eligible++;
      if (days.has(target)) item.returned++;
    }
  }
  for (const item of result) if (item.eligible) item.rate = item.returned / item.eligible;
  return result;
}

export type TechniqueSummary = {
  name: string;
  kind: "type" | "technique";
  boards: number;
  players: number;
  solved: number;
  revealed: number;
  inProgress: number;
};

type Board = Pick<Puzzle, "publishedAt" | "puzzleType" | "metadata">;
type Quality = Pick<DailyPuzzleQualitySummary, "puzzleDate" | "players" | "outcomes">;

export function summarizeTechniques(
  rows: Quality[],
  boards: Board[],
  now: Date
): TechniqueSummary[] {
  const until = closedDayBoundary(now);
  const byDay = new Map<string, Board | null>();
  for (const board of boards) {
    const key = dayKey(board.publishedAt.getTime());
    // A date with more than one publication can't safely be attributed.
    byDay.set(key, byDay.has(key) ? null : board);
  }
  const totals = new Map<string, TechniqueSummary>();
  for (const row of rows) {
    const board = byDay.get(row.puzzleDate);
    if (!board || row.puzzleDate >= until || row.players <= 0) continue;
    const technique = board.metadata?.techniqueId?.trim();
    const name = technique || board.puzzleType?.trim() || board.metadata?.puzzleType?.trim();
    if (!name) continue;
    const kind = technique ? "technique" : "type";
    const key = `${kind}-${name}`;
    const item = totals.get(key) ?? {
      name,
      kind,
      boards: 0,
      players: 0,
      solved: 0,
      revealed: 0,
      inProgress: 0,
    };
    item.boards++;
    item.players += row.players;
    item.solved += row.outcomes.solved;
    item.revealed += row.outcomes.revealed;
    item.inProgress += row.outcomes.inProgress;
    totals.set(key, item);
  }
  return Array.from(totals.values()).sort(
    (a, b) => b.players - a.players || a.name.localeCompare(b.name)
  );
}

export async function getTechniqueSummary(rows: Quality[], now: Date) {
  const until = closedDayBoundary(now);
  const dates = rows
    .map((row) => row.puzzleDate)
    .filter((d) => DAILY.test(d) && d < until)
    .sort();
  const first = dates[0];
  if (!first) return [];
  const boards = await getCollection<Puzzle>("puzzles")
    .find<Board>(
      { publishedAt: { $gte: new Date(first), $lt: new Date(until) } },
      {
        projection: {
          _id: 0,
          publishedAt: 1,
          puzzleType: 1,
          "metadata.puzzleType": 1,
          "metadata.techniqueId": 1,
        },
        maxTimeMS: 4000,
      }
    )
    .toArray();
  return summarizeTechniques(rows, boards, now);
}

// The public percentage endpoint and the admin dashboard may run together.
// Cache only completed aggregate counts, never cursors, identifiers or request promises.
let recent: { date: string; expires: number; rows: DailyReturn[] } | undefined;
export async function dailyReturnReport(now = new Date()) {
  const date = closedDayBoundary(now);
  if (recent && recent.date === date && recent.expires > now.getTime()) return recent.rows;
  const rows = await getDailyReturns(now);
  recent = { date, expires: now.getTime() + 15 * 60_000, rows };
  return rows;
}
