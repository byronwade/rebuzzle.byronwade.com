/**
 * Dev Mode APIs. Admin-only outside local development (see lib/dev-access).
 */

import { getWorkersAIDiagnostics, probeWorkersAI } from "@/ai/client";
import { db } from "@/db";
import { authorizeDevMode } from "@/lib/dev-access";
import { getUtcPuzzleDate } from "@/lib/game/daily-lock";
import { toPublicPuzzle } from "@/lib/game/public-puzzle";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { regenerateTodaysPuzzle } from "@/server/actions/regeneratePuzzleActions";

export async function GET(request: Request) {
  const access = await authorizeDevMode(request);
  if (!access.ok) {
    return HttpResponse.json(
      { success: false, allowed: false, error: access.error },
      {
        status: access.status,
        headers: { "Cache-Control": buildCacheControl({ private: true }) },
      }
    );
  }
  const authUser = access.user;

  const puzzleDate = getUtcPuzzleDate();
  const [puzzle, lock] = await Promise.all([
    db.puzzleOps.findTodaysPuzzle(),
    db.puzzleAttemptOps.hasTodayAttempt(authUser.userId, puzzleDate),
  ]);

  return HttpResponse.json(
    {
      success: true,
      allowed: true,
      puzzleDate,
      puzzle: puzzle
        ? toPublicPuzzle({
            id: puzzle.id,
            puzzle: puzzle.puzzle ?? puzzle.rebusPuzzle,
            puzzleType: puzzle.puzzleType ?? "rebus",
            difficulty: puzzle.difficulty,
          })
        : null,
      lock,
      ai: getWorkersAIDiagnostics(),
      gateway: getWorkersAIDiagnostics(),
    },
    { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
  );
}

type DevAction = "clear-attempts" | "lock-win" | "lock-lose" | "regenerate";

export async function POST(request: Request) {
  try {
    const access = await authorizeDevMode(request);
    if (!access.ok) {
      return HttpResponse.json(
        { success: false, error: access.error },
        {
          status: access.status,
          headers: { "Cache-Control": buildCacheControl({ private: true }) },
        }
      );
    }
    const authUser = access.user;

    const body = (await request.json().catch(() => ({}))) as {
      action?: DevAction;
      puzzleType?: string;
    };

    const action = body.action;
    if (!action) {
      return HttpResponse.json(
        { success: false, error: "action required" },
        {
          status: 400,
          headers: { "Cache-Control": buildCacheControl({ private: true }) },
        }
      );
    }

    const puzzleDate = getUtcPuzzleDate();
    const userId = authUser.userId;

    if (action === "clear-attempts") {
      const deleted = await db.puzzleAttemptOps.clearAttemptsForDate(userId, puzzleDate);
      return HttpResponse.json(
        {
          success: true,
          action,
          deleted,
          message: `Cleared ${deleted} attempt(s) for ${puzzleDate}`,
        },
        { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    if (action === "lock-win" || action === "lock-lose") {
      const puzzle = await db.puzzleOps.findTodaysPuzzle();
      if (!puzzle) {
        return HttpResponse.json(
          { success: false, error: "No puzzle for today — regenerate first" },
          {
            status: 404,
            headers: { "Cache-Control": buildCacheControl({ private: true }) },
          }
        );
      }

      await db.puzzleAttemptOps.clearAttemptsForDate(userId, puzzleDate);

      const isWin = action === "lock-win";
      await db.puzzleAttemptOps.create({
        id: crypto.randomUUID(),
        userId,
        puzzleId: puzzle.id,
        attemptedAnswer: isWin ? puzzle.answer : "dev-mode-wrong-guess",
        isCorrect: isWin,
        abandoned: !isWin,
        isFinal: true,
        puzzleDate,
        attemptedAt: new Date(),
        completedAt: isWin ? new Date() : undefined,
        attemptNumber: isWin ? 1 : 5,
        maxAttempts: 5,
        timeSpentSeconds: 42,
        hintsUsed: 0,
      });

      return HttpResponse.json(
        {
          success: true,
          action,
          message: isWin ? "Locked as WIN for today" : "Locked as LOSS for today",
          puzzleId: puzzle.id,
        },
        { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    if (action === "regenerate") {
      // Fail fast with an actionable message before deleting today's puzzle
      const authProbe = probeWorkersAI();
      if (!authProbe.ok) {
        return HttpResponse.json(
          {
            success: false,
            error: authProbe.error,
            ai: authProbe.diagnostics,
            gateway: authProbe.diagnostics,
          },
          {
            status: 503,
            headers: { "Cache-Control": buildCacheControl({ private: true }) },
          }
        );
      }

      const result = await regenerateTodaysPuzzle(body.puzzleType || undefined);
      if (!result.success) {
        return HttpResponse.json(
          {
            success: false,
            error: result.message,
            ai: getWorkersAIDiagnostics(),
            gateway: getWorkersAIDiagnostics(),
          },
          {
            status: 500,
            headers: { "Cache-Control": buildCacheControl({ private: true }) },
          }
        );
      }

      return HttpResponse.json(
        {
          success: true,
          action,
          message: result.message,
          candidate: result.candidate,
          gateway: authProbe.diagnostics,
        },
        { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    return HttpResponse.json(
      { success: false, error: "Unknown action" },
      {
        status: 400,
        headers: { "Cache-Control": buildCacheControl({ private: true }) },
      }
    );
  } catch (error) {
    console.error("[dev/session]", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Dev action failed",
      },
      {
        status: 500,
        headers: { "Cache-Control": buildCacheControl({ private: true }) },
      }
    );
  }
}
