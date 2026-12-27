import { ensureConnection, getCollection } from "@/db/mongodb";
import { getUtcPuzzleDate, isLocalPuzzleDateLiveSomewhere } from "@/lib/game/daily-lock";
import {
  buildDailySolveDistribution,
  type DailySolveCounts,
} from "@/lib/game/daily-solve-distribution";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { rateLimiters } from "@/lib/middleware/rate-limit";

const PRIVATE_HEADERS = { "Cache-Control": buildCacheControl({ private: true }) };
const PUZZLE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

function errorResponse(status: number, error: string) {
  return HttpResponse.json({ error }, { status, headers: PRIVATE_HEADERS });
}

export async function GET(request: Request) {
  try {
    const limit = await rateLimiters.public(request);
    if (limit && !limit.success) return errorResponse(429, "Too many requests");

    const puzzleId = new URL(request.url).searchParams.get("puzzleId")?.trim() ?? "";
    if (!PUZZLE_ID_PATTERN.test(puzzleId)) return errorResponse(400, "Invalid puzzle ID");

    await ensureConnection();
    const puzzle = await getCollection("puzzles").findOne(
      { id: puzzleId },
      {
        projection: {
          id: 1,
          active: 1,
          publishedAt: 1,
          "metadata.source": 1,
          "metadata.communityPlayable": 1,
          "metadata.dailyPublicationKey": 1,
        },
      }
    );

    const publishedAt =
      puzzle?.publishedAt instanceof Date
        ? puzzle.publishedAt
        : new Date(String(puzzle?.publishedAt ?? ""));
    // publishedAt is the UTC-midnight key of a local-calendar daily: east of UTC it is
    // already playable before that instant, so accept any date that is live somewhere.
    const isPublished =
      Number.isFinite(publishedAt.getTime()) &&
      (publishedAt.getTime() <= Date.now() ||
        isLocalPuzzleDateLiveSomewhere(getUtcPuzzleDate(publishedAt), new Date()));
    // Studio-lottery promotions keep source "user" + communityPlayable but carry a
    // daily publication key; they are the real daily that day. Community-only
    // puzzles have no key and stay excluded.
    const dailyPublicationKey = puzzle?.metadata?.dailyPublicationKey;
    const isPromotedDaily = typeof dailyPublicationKey === "string" && dailyPublicationKey !== "";
    const isOfficial =
      isPromotedDaily ||
      (puzzle?.metadata?.source !== "user" && puzzle?.metadata?.communityPlayable !== true);
    if (puzzle?.active !== true || !isPublished || !isOfficial) {
      return errorResponse(404, "Puzzle not found");
    }

    const attempts = getCollection("puzzleAttempts");
    const [counts = { oneGuess: 0, twoGuesses: 0, threeGuesses: 0, fourPlus: 0 }] = await attempts
      .aggregate<DailySolveCounts>([
        {
          $match: {
            puzzleId,
            // Archive replays (lock key `archive:{id}`) are not original daily solves:
            // keep them out of both the mix and the availability threshold.
            puzzleDate: { $not: /^archive:/ },
            isCorrect: true,
            isFinal: true,
            attemptType: { $ne: "finalization" },
            userId: { $type: "string", $ne: "" },
            attemptNumber: { $type: "number", $gte: 1 },
          },
        },
        {
          $match: {
            $expr: { $eq: ["$attemptNumber", { $floor: "$attemptNumber" }] },
          },
        },
        { $group: { _id: "$userId", attemptNumber: { $min: "$attemptNumber" } } },
        {
          $group: {
            _id: {
              $switch: {
                branches: [
                  { case: { $eq: ["$attemptNumber", 1] }, then: "oneGuess" },
                  { case: { $eq: ["$attemptNumber", 2] }, then: "twoGuesses" },
                  { case: { $eq: ["$attemptNumber", 3] }, then: "threeGuesses" },
                ],
                default: "fourPlus",
              },
            },
            count: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: null,
            oneGuess: { $sum: { $cond: [{ $eq: ["$_id", "oneGuess"] }, "$count", 0] } },
            twoGuesses: { $sum: { $cond: [{ $eq: ["$_id", "twoGuesses"] }, "$count", 0] } },
            threeGuesses: { $sum: { $cond: [{ $eq: ["$_id", "threeGuesses"] }, "$count", 0] } },
            fourPlus: { $sum: { $cond: [{ $eq: ["$_id", "fourPlus"] }, "$count", 0] } },
          },
        },
        { $project: { _id: 0, oneGuess: 1, twoGuesses: 1, threeGuesses: 1, fourPlus: 1 } },
      ])
      .toArray();

    return HttpResponse.json(buildDailySolveDistribution(counts), { headers: PRIVATE_HEADERS });
  } catch (error) {
    console.error("Error fetching daily solve distribution:", error);
    return errorResponse(500, "Failed to fetch daily solve distribution");
  }
}
