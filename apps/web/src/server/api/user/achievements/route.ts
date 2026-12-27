/**
 * User Achievements API Route
 *
 * GET  - Current user's achievements and progress
 * POST - Only share_result manual awards (game achievements come from /api/puzzles/guess)
 */

import { userAchievementOps, userOps } from "@/db/operations";
import {
  ALL_ACHIEVEMENTS,
  awardAchievement,
  getAllAchievementsWithStatus,
  getUserAchievementProgress,
} from "@/lib/achievements";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { type HttpRequest, HttpResponse } from "@/lib/http/response";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { rateLimiters } from "@/lib/middleware/rate-limit";
import { sendAchievementUnlockedEmail } from "@/lib/notifications/email-service";
import { resolveRequestTimeZone } from "@/lib/timezone";

/** Achievements that may be claimed from the client (everything else is server-only). */
const CLIENT_AWARDABLE = new Set(["share_first"]);

export async function GET(request: HttpRequest) {
  try {
    const authUser = await getAuthenticatedUser(request);
    const user = authUser ? await userOps.findById(authUser.userId) : null;

    if (!user) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const [progress, recentUnlocks, withStatus] = await Promise.all([
      getUserAchievementProgress(user.id),
      userAchievementOps.getRecentUnlocks(user.id, 10),
      getAllAchievementsWithStatus(user.id),
    ]);

    const unlocked = withStatus.flatMap((row) =>
      row.unlocked
        ? [
            {
              id: row.definition.id,
              achievementId: row.definition.id,
              unlockedAt: row.unlockedAt,
              achievement: {
                name: row.definition.name,
                description: row.definition.description,
                icon: row.definition.icon,
                rarity: row.definition.rarity,
                points: row.definition.points,
                category: row.definition.category,
              },
            },
          ]
        : []
    );

    return HttpResponse.json(
      {
        success: true,
        progress,
        unlocked,
        recentUnlocks: recentUnlocks.map((u) => ({
          id: u.id,
          achievementId: u.achievementId,
          unlockedAt: u.unlockedAt,
          achievement: {
            name: u.achievement.name,
            description: u.achievement.description,
            icon: u.achievement.icon,
            rarity: u.achievement.rarity,
            points: u.achievement.pointsAwarded,
            category: u.achievement.category,
          },
        })),
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("Error fetching user achievements:", error);
    return HttpResponse.json(
      { success: false, error: "Failed to fetch user achievements" },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}

export async function POST(request: HttpRequest) {
  try {
    const authUser = await getAuthenticatedUser(request);
    const user = authUser ? await userOps.findById(authUser.userId) : null;

    if (!user) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const limit = await rateLimiters.api(request);
    if (limit && !limit.success) {
      return HttpResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const body = await request.json();
    const { gameContext, manualAward } = body;

    // Client-trusted gameContext is no longer accepted — /api/puzzles/guess awards these.
    if (gameContext) {
      return HttpResponse.json(
        {
          success: false,
          error: "Game achievements are awarded automatically via /api/puzzles/guess",
        },
        { status: 403, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    if (!manualAward) {
      return HttpResponse.json(
        { success: false, error: "Missing manualAward" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const { achievementId } = manualAward;
    if (!achievementId || typeof achievementId !== "string") {
      return HttpResponse.json(
        { success: false, error: "Invalid achievementId" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    if (!CLIENT_AWARDABLE.has(achievementId)) {
      return HttpResponse.json(
        { success: false, error: "This achievement cannot be claimed from the client" },
        { status: 403, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const achievement = ALL_ACHIEVEMENTS.find((a) => a.id === achievementId);
    if (!achievement) {
      return HttpResponse.json(
        { success: false, error: `Achievement not found: ${achievementId}` },
        { status: 404, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // share_first: require today's puzzle to be finished first
    if (achievementId === "share_first") {
      const { puzzleAttemptOps } = await import("@/db/operations");
      const requestTimeZone = await resolveRequestTimeZone();
      const timeZone = await resolveStableJourneyTimeZone(user.id, requestTimeZone);
      const localDateKey = getLocalPuzzleDate(new Date(), timeZone);
      const lock = await puzzleAttemptOps.hasTodayAttempt(user.id, localDateKey);
      if (!lock.hasAttempt) {
        return HttpResponse.json(
          { success: false, error: "Finish today's puzzle before sharing for achievements" },
          { status: 403, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
        );
      }
    }

    const awarded = await awardAchievement(user.id, achievementId);

    if (awarded && !user.isGuest) {
      const progress = await getUserAchievementProgress(user.id);
      await sendAchievementUnlockedEmail(user.email, {
        username: user.username,
        achievementName: achievement.name,
        achievementDescription: achievement.description,
        achievementRarity: achievement.rarity,
        achievementPoints: achievement.points,
        achievementIcon: achievement.icon,
        totalUnlocked: progress.unlocked,
        totalAchievements: progress.total,
      });
    }

    return HttpResponse.json(
      {
        success: true,
        awarded,
        achievementId,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("Error checking achievements:", error);
    return HttpResponse.json(
      { success: false, error: "Failed to check achievements" },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
