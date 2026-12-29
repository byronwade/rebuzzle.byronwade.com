import { db } from "@/db";
import { isAdmin } from "@/lib/admin-auth";
import { isSessionRevoked } from "@/lib/auth/session-revocation";
import { AUTH_COOKIE_NAME, LEGACY_AUTH_COOKIE_NAME } from "@/lib/cookies";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { verifyToken } from "@/lib/jwt";
import { resolveRequestTimeZone } from "@/lib/timezone";
import { cookies } from "@/server/request";
import type { GameData, PuzzleMetadata, PuzzleType, PuzzleVisual } from "../../lib/gameSettings";
import { getTodaysPuzzle } from "./puzzleGenerationActions";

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
  /** True when we couldn't determine status — caller should fail closed */
  statusUnknown?: boolean;
};

/**
 * Check if user has already finalized today's puzzle (success or failure).
 * Fail closed on errors so a DB blip can't reopen the board.
 */
async function readAttemptStatus(
  userId: string | null,
  localDateKey: string
): Promise<AttemptStatus> {
  try {
    if (!userId) {
      return { hasAttempt: false, wasSuccessful: false };
    }
    const result = await db.puzzleAttemptOps.hasTodayAttempt(userId, localDateKey);
    return {
      hasAttempt: result.hasAttempt,
      wasSuccessful: result.wasSuccessful,
    };
  } catch (error) {
    console.error("[isPuzzleCompletedForToday] Error:", error);
    return { hasAttempt: true, wasSuccessful: false, statusUnknown: true };
  }
}

/** Whether the signed-in user can use ?preview=true to bypass the daily lock UI. */
async function canUsePuzzlePreview(userId: string | null): Promise<boolean> {
  try {
    if (!userId) return false;
    return await isAdmin(userId);
  } catch {
    return false;
  }
}

/** Resolve identity and local day once per request. Never share a result between players. */
export async function loadDailyBoard(requestPreview: boolean) {
  const [userId, requestTimeZone] = await Promise.all([
    getCurrentUserId(),
    resolveRequestTimeZone(),
  ]);
  const timeZone = await resolveStableJourneyTimeZone(userId, requestTimeZone);
  const localDateKey = getLocalPuzzleDate(new Date(), timeZone);
  const [attemptStatus, gameData, previewAllowed] = await Promise.all([
    readAttemptStatus(userId, localDateKey),
    fetchGameData(localDateKey),
    requestPreview ? canUsePuzzlePreview(userId) : false,
  ]);
  return { attemptStatus, gameData, previewAllowed };
}

export type PublicGameData = Omit<GameData, "answer"> & {
  /** Never populated for an active board */
  answer?: undefined;
};

function emptyGameData(): PublicGameData {
  return {
    id: "",
    puzzle: "",
    explanation: "",
    difficulty: 3,
    leaderboard: [],
    hints: [],
    metadata: {},
    isCompleted: false,
    blogPost: null,
  };
}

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
  try {
    const requestTimeZone = await resolveRequestTimeZone();
    const userId = await getCurrentUserId();
    const timeZone = await resolveStableJourneyTimeZone(userId, requestTimeZone);
    const localDateKey = getLocalPuzzleDate(new Date(), timeZone);
    const puzzleResult = await getTodaysPuzzle(undefined, localDateKey, {
      allowAiGenerate: false,
    });
    const puzzle = (puzzleResult.success ? puzzleResult.puzzle : null) as TodaysPuzzle | null;

    if (!puzzle) {
      return { answer: "", explanation: "", difficulty: 5, locked: false };
    }

    let locked = false;
    if (userId) {
      const status = await db.puzzleAttemptOps.hasTodayAttempt(userId, localDateKey);
      locked = status.hasAttempt;
    }

    return {
      answer: locked ? puzzle.answer : "",
      explanation: locked ? puzzle.explanation || "" : "",
      difficulty: toDifficulty(puzzle.difficulty),
      puzzleType: (puzzle.puzzleType || "rebus") as PuzzleType,
      locked,
      puzzleId: puzzle.id,
    };
  } catch (error) {
    console.error("[fetchGameOverSolution] Error:", error);
    return { answer: "", explanation: "", difficulty: 5, locked: false };
  }
}

/**
 * Fetch today's puzzle payload for the game board.
 * The answer is intentionally omitted — guesses go through /api/puzzles/guess.
 */
async function fetchGameData(localDateKey: string): Promise<PublicGameData> {
  try {
    // Never run Eve/AI on the interactive board path — cron owns generation.
    // Serve the puzzle for the player's *local* calendar day (generated once
    // under that YYYY-MM-DD publication key, unlocked after local midnight).
    const result = await getTodaysPuzzle(undefined, localDateKey, { allowAiGenerate: false });
    const puzzle = (result.success ? result.puzzle : null) as TodaysPuzzle | null;

    if (!puzzle) {
      return emptyGameData();
    }

    const puzzleDisplay = puzzle.puzzle || puzzle.rebusPuzzle || "";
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
      puzzle: puzzleDisplay,
      puzzleType,
      // answer omitted — never ship the solution to an active client
      explanation: "", // revealed after lock via /api/puzzles/guess
      difficulty: toDifficulty(puzzle.difficulty),
      hints: puzzle.hints || [],
      visual: puzzle.visual,
      leaderboard: [],
      isCompleted: false,
      metadata: {
        ...metadata,
        publishedAt: localDateKey,
        visualStyleId: puzzle.visual?.styleId,
      },
      blogPost: null,
    };
  } catch (error) {
    console.error("[fetchGameData] Error:", error);
    return emptyGameData();
  }
}
