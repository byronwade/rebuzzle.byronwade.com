/**
 * The original achievement list, read-only.
 *
 * Medals replaced it (see lib/progression). The desktop and Expo apps still read
 * it, and players keep what they earned from it, but nothing new is awarded.
 */

import { type AchievementDefinition, ALL_ACHIEVEMENTS } from "@rebuzzle/game-logic";
import { achievementOps, userAchievementOps } from "@/db/operations";

/** Copies the list into the database, where unlocks are joined to it. */
export async function initializeAchievements(): Promise<void> {
  await achievementOps.upsertMany(
    ALL_ACHIEVEMENTS.map((def) => ({
      id: def.id,
      name: def.name,
      description: def.description,
      hint: def.hint,
      icon: def.icon,
      category: def.category,
      rarity: def.rarity,
      pointsAwarded: def.points,
      order: def.order,
      secret: def.secret,
      createdAt: new Date(),
    }))
  );
}

export async function getUserAchievementProgress(userId: string) {
  const [achievements, recentUnlocks] = await Promise.all([
    getAllAchievementsWithStatus(userId),
    userAchievementOps.getRecentUnlocks(userId, 5),
  ]);
  const points = (list: typeof achievements) =>
    list.reduce((sum, { definition }) => sum + definition.points, 0);
  const unlocked = achievements.filter((achievement) => achievement.unlocked);

  return {
    unlocked: unlocked.length,
    total: achievements.length,
    percentage: Math.round((unlocked.length / achievements.length) * 100),
    pointsEarned: points(unlocked),
    totalPossiblePoints: points(achievements),
    recentUnlocks: recentUnlocks.map((u) => ({
      achievementId: u.achievementId,
      unlockedAt: u.unlockedAt,
      achievement: {
        name: u.achievement.name,
        description: u.achievement.description,
        icon: u.achievement.icon,
        rarity: u.achievement.rarity,
        points: u.achievement.pointsAwarded,
      },
    })),
  };
}

export async function getAllAchievementsWithStatus(userId: string): Promise<
  Array<{
    definition: AchievementDefinition;
    unlocked: boolean;
    unlockedAt?: Date;
  }>
> {
  const userAchievements = await userAchievementOps.findByUser(userId);
  const unlockedAt = new Map(userAchievements.map((ua) => [ua.achievementId, ua.unlockedAt]));

  return ALL_ACHIEVEMENTS.map((definition) => ({
    definition,
    unlocked: unlockedAt.has(definition.id),
    unlockedAt: unlockedAt.get(definition.id),
  }));
}
