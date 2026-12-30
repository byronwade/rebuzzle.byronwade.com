import { db } from "@/db";
import { type LeaderboardTimeframe, timeframeStart } from "@/db/operations";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { getCachedLeaderboardData, type LeaderboardSortBy } from "@/lib/cache/leaderboard";
import { getAuthTokenFromRequest } from "@/lib/cookies";
import { resolveCurrentStreak } from "@/lib/game/retention-stats";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import {
  BOARD_SIZE,
  type BoardId,
  type BoardPlayer,
  boardFrom,
  type OwnStanding,
} from "@/lib/leaderboard";

const TIMEFRAMES: readonly LeaderboardTimeframe[] = ["today", "week", "month", "allTime"];

async function resolveOwnStanding(
  id: string,
  name: string,
  board: BoardId,
  players: readonly BoardPlayer[]
): Promise<OwnStanding | null> {
  const listed = players.find((player) => player.id === id);
  if (listed) return { ...listed, rank: players.indexOf(listed) + 1 };
  try {
    const stats = await db.userStatsOps.findByUserId(id);
    const you: BoardPlayer = {
      id,
      name,
      level: stats?.level ?? 1,
      points: stats?.points ?? 0,
      streak: stats ? resolveCurrentStreak(stats) : 0,
    };
    if (board === "streak" || you.points === 0) return { ...you, rank: null };
    const opened = timeframeStart(board);
    const counts = !opened || (stats?.lastPlayDate && new Date(stats.lastPlayDate) >= opened);
    return { ...you, rank: counts ? await db.userStatsOps.getUserRank(id, board) : null };
  } catch (error) {
    console.error("[leaderboard api own place]", error);
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const hasListParam = searchParams.has("list");
    const parsedLimit = Number.parseInt(
      searchParams.get("limit") || String(hasListParam ? BOARD_SIZE : 10),
      10
    );
    const limit = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 100)
      : hasListParam
        ? BOARD_SIZE
        : 10;

    let board: BoardId;
    let timeframe: LeaderboardTimeframe;
    let sortBy: LeaderboardSortBy;

    if (hasListParam) {
      board = boardFrom(searchParams.get("list"));
      sortBy = board === "streak" ? "streak" : "points";
      timeframe = board === "streak" ? "allTime" : board;
    } else {
      const rawTimeframe = searchParams.get("timeframe");
      timeframe = TIMEFRAMES.includes(rawTimeframe as LeaderboardTimeframe)
        ? (rawTimeframe as LeaderboardTimeframe)
        : "allTime";
      sortBy = searchParams.get("sortBy") === "streak" ? "streak" : "points";
      board = sortBy === "streak" ? "streak" : timeframe;
    }

    const cookieHeader = request.headers.get("cookie") ?? "";
    const hasAuthCredentials = Boolean(
      request.headers.get("authorization") ||
        getAuthTokenFromRequest(request) ||
        /(?:^|;\s*)rebuzzle_guest_token=/.test(cookieHeader)
    );
    const [leaderboard, viewer] = await Promise.all([
      getCachedLeaderboardData(limit, timeframe, sortBy),
      hasAuthCredentials ? getAuthenticatedUser(request).catch(() => null) : Promise.resolve(null),
    ]);

    const players: BoardPlayer[] = leaderboard.map(({ user, stats }) => ({
      id: user.id,
      name: user.username,
      level: stats.level,
      points: stats.points,
      streak: stats.streak,
    }));

    const you = viewer
      ? await resolveOwnStanding(viewer.userId, viewer.username, board, players)
      : null;

    const isPrivate = Boolean(viewer || hasAuthCredentials);
    return HttpResponse.json(
      {
        success: true,
        board,
        leaderboard,
        players,
        you,
        sortBy,
      },
      {
        headers: {
          "Cache-Control": isPrivate
            ? "private, no-store"
            : buildCacheControl({
                public: true,
                maxAge: 30,
                sMaxAge: 60,
                staleWhileRevalidate: 120,
              }),
          Vary: "Authorization, Cookie",
        },
      }
    );
  } catch (error) {
    console.error("Leaderboard error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to fetch leaderboard",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
