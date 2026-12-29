/** The original achievements a player holds, for the desktop and Expo apps. */

import { userAchievementOps, userOps } from "@/db/operations";
import { getAllAchievementsWithStatus, getUserAchievementProgress } from "@/lib/achievements";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { type HttpRequest, HttpResponse } from "@/lib/http/response";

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

/** Kept for older apps, which still ask for awards. Medals come only from playing the daily. */
export async function POST() {
  return HttpResponse.json(
    { success: false, error: "Medals are earned by playing the daily puzzle" },
    { status: 403, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
  );
}
