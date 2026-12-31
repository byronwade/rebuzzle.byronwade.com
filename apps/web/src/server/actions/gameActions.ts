import { AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME } from "@/lib/cookies";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { toPublicVisual } from "@/lib/game/public-visual";
import { verifyToken } from "@/lib/jwt";
import { resolveRequestTimeZone } from "@/lib/timezone";
import { cachedActiveBoard } from "@/server/active-board-cache";
import { cookies } from "@/server/request";
import type { GameData, PuzzleMetadata, PuzzleType, PuzzleVisual } from "../../lib/gameSettings";

/** Shape returned by getTodaysPuzzle (cached DB hit or generated/fallback). */
type TodaysPuzzle = {
  id?: string;
  puzzle?: string;
  rebusPuzzle?: string;
  puzzleType?: string;
  difficulty: number | string;
  answer: string;
  explanation?: string;
  hints?: string[];
  topic?: string;
  keyword?: string;
  category?: string;
  relevanceScore?: number;
  visual?: PuzzleVisual;
  source?: string;
  attribution?: {
    userId: string;
    username: string;
    submissionId: string;
    profilePath: string;
  };
};

/**
 * Get current user ID from auth cookie
 */
async function getCurrentUserId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const authToken =
      cookieStore.get(AUTH_COOKIE_NAME)?.value || cookieStore.get(LEGACY_AUTH_COOKIE_NAME)?.value;

    if (!authToken) {
      return null;
    }

    const payload = await verifyToken(authToken);
    if (!payload?.userId) return null;
    const { isSessionRevoked } = await import("@/lib/auth/session-revocation");
    if (await isSessionRevoked(payload.userId, payload.iat)) return null;
    return payload.userId;
  } catch (error) {
    console.error("[getCurrentUserId] Error:", error);
    return null;
  }
}

export type AttemptStatus = {
  hasAttempt: boolean;
  wasSuccessful: boolean;
};

/**
 * Check if user has already finalized today's puzzle (success or failure).
 * Throws when that can't be read, so a DB blip can't reopen the board.
 */
async function readAttemptStatus(
  userId: string | null,
  localDateKey: string
): Promise<AttemptStatus> {
  if (!userId) {
    return { hasAttempt: false, wasSuccessful: false };
  }
  const { db } = await import("@/db");
  const result = await db.puzzleAttemptOps.hasTodayAttempt(userId, localDateKey);
  return {
    hasAttempt: result.hasAttempt,
    wasSuccessful: result.wasSuccessful,
  };
}

/** Throws when the puzzle can't be read. Every day has one, so none is never an answer. */
async function readPuzzle(localDateKey: string): Promise<TodaysPuzzle> {
  // Never run Eve/AI on the interactive board path — cron owns generation.
  // Serve the puzzle for the player's *local* calendar day (generated once
  // under that YYYY-MM-DD publication key, unlocked after local midnight).
  const { getTodaysPuzzle } = await import("./puzzleGenerationActions");
  const result = await getTodaysPuzzle(undefined, localDateKey, { allowAiGenerate: false });
  if (!result.success || !result.puzzle) {
    throw new Error(`The puzzle for ${localDateKey} could not be read`);
  }
  return result.puzzle as TodaysPuzzle;
}

/** Whether the signed-in user can use ?preview=true to bypass the daily lock UI. */
async function canUsePuzzlePreview(userId: string | null): Promise<boolean> {
  try {
    if (!userId) return false;
    const { isAdmin } = await import("@/lib/admin-auth");
    return await isAdmin(userId);
  } catch {
    return false;
  }
}

// Anonymous players have no saved reset zone. resolveRequestTimeZone has
// already validated the cookie, header and Cloudflare fallback in that order.
async function boardTimeZone(userId: string | null, requestTimeZone: string) {
  if (!userId) return requestTimeZone;
  const { resolveStableJourneyTimeZone } = await import("@/lib/journey-timezone");
  return resolveStableJourneyTimeZone(userId, requestTimeZone);
}

/** Resolve identity and local day once per request. Never share a result between players. */
export async function loadDailyBoard(requestPreview: boolean) {
  const [userId, requestTimeZone] = await Promise.all([
    getCurrentUserId(),
    resolveRequestTimeZone(),
  ]);
  const timeZone = await boardTimeZone(userId, requestTimeZone);
  const localDateKey = getLocalPuzzleDate(new Date(), timeZone);
  const [attemptStatus, gameData, previewAllowed] = await Promise.all([
    readAttemptStatus(userId, localDateKey),
    fetchGameData(localDateKey),
    requestPreview ? canUsePuzzlePreview(userId) : false,
  ]);
  return { attemptStatus, gameData, previewAllowed, puzzleDay: localDateKey };
}

export type PublicGameData = Omit<GameData, "answer"> & {
  /** Never populated for an active board */
  answer?: undefined;
};

function toDifficulty(difficulty: number | string): number {
  if (typeof difficulty === "number") {
    return difficulty;
  }
  if (difficulty === "easy") return 3;
  if (difficulty === "medium") return 5;
  if (difficulty === "hard") return 7;
  return Number(difficulty) || 5;
}

/**
 * Solution payload for /game-over — only after the daily lock is held.
 */
export async function fetchGameOverSolution(): Promise<{
  answer: string;
  explanation: string;
  difficulty: number;
  puzzleType?: PuzzleType;
  locked: boolean;
  puzzleId?: string;
}> {
  const requestTimeZone = await resolveRequestTimeZone();
  const userId = await getCurrentUserId();
  const timeZone = await boardTimeZone(userId, requestTimeZone);
  const localDateKey = getLocalPuzzleDate(new Date(), timeZone);
  const [puzzle, { hasAttempt: locked }] = await Promise.all([
    readPuzzle(localDateKey),
    readAttemptStatus(userId, localDateKey),
  ]);

  return {
    answer: locked ? puzzle.answer : "",
    explanation: locked ? puzzle.explanation || "" : "",
    difficulty: toDifficulty(puzzle.difficulty),
    puzzleType: (puzzle.puzzleType || "rebus") as PuzzleType,
    locked,
    puzzleId: puzzle.id,
  };
}

/**
 * Fetch today's puzzle payload for the game board.
 * The answer is intentionally omitted — guesses go through /api/puzzles/guess.
 */
async function fetchGameData(localDateKey: string): Promise<PublicGameData> {
  // Keep the editing and generation modules off the published-day path.
  // On a miss use the existing reserve flow, outside both caches.
  const published = await cachedActiveBoard(localDateKey, async () => {
    const { readPublishedDailyPuzzle } = await import("@/lib/cache/daily-puzzle");
    const puzzle = await readPublishedDailyPuzzle(localDateKey).catch(() => null);
    return puzzle ? projectBoard(puzzle, localDateKey) : null;
  });
  return published ?? projectBoard(await readPuzzle(localDateKey), localDateKey);
}

function projectBoard(puzzle: TodaysPuzzle, localDateKey: string): PublicGameData {
  const puzzleType = (puzzle.puzzleType || "rebus") as PuzzleType;

  const metadata = {
    topic: puzzle.topic,
    // Never include keyword — it was derived from the answer
    category: puzzle.category,
    relevanceScore: puzzle.relevanceScore,
    hints: puzzle.hints,
    puzzleType,
    source: puzzle.source,
    attribution: puzzle.attribution,
  } as PuzzleMetadata;

  return {
    id: puzzle.id || "",
    puzzle: puzzle.puzzle || puzzle.rebusPuzzle || "",
    puzzleType,
    // answer omitted — never ship the solution to an active client
    explanation: "", // revealed after lock via /api/puzzles/guess
    difficulty: toDifficulty(puzzle.difficulty),
    hints: puzzle.hints || [],
    visual: toPublicVisual(puzzle.visual) as PuzzleVisual | undefined,
    leaderboard: [],
    isCompleted: false,
    metadata: {
      ...metadata,
      publishedAt: localDateKey,
      visualStyleId: puzzle.visual?.styleId,
    },
    blogPost: null,
  };
}
