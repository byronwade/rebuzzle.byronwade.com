/** Levels and ranks. Safe to import in client code. */

/** What the first four levels cost. They come quickly so a first week shows progress. */
const EARLY_LEVELS = [100, 150, 200, 250];

/**
 * What every later level costs. It never grows, so a level always means about
 * the same amount of play. iOS builds before the medals update reject a level
 * that costs more than this.
 */
const LEVEL_COST = 300;

export interface LevelProgress {
  level: number;
  intoLevel: number;
  forLevel: number;
}

/** Total XP at which a level begins. */
export function xpForLevel(level: number): number {
  const passed = Math.max(0, Math.floor(level) - 1);
  const early = EARLY_LEVELS.slice(0, passed).reduce((sum, cost) => sum + cost, 0);
  return early + Math.max(0, passed - EARLY_LEVELS.length) * LEVEL_COST;
}

export function levelProgress(totalXP: number): LevelProgress {
  let left = Number.isFinite(totalXP) ? Math.max(0, totalXP) : 0;
  let level = 1;
  for (const forLevel of EARLY_LEVELS) {
    if (left < forLevel) return { level, intoLevel: left, forLevel };
    left -= forLevel;
    level += 1;
  }
  return {
    level: level + Math.floor(left / LEVEL_COST),
    intoLevel: left % LEVEL_COST,
    forLevel: LEVEL_COST,
  };
}

/** Dots spaced evenly round a circle, each joined to the dots `steps` places along. */
export interface Emblem {
  points: number;
  steps: readonly number[];
}

export interface Rank {
  index: number;
  name: string;
  /** The level at which it is reached. */
  level: number;
  emblem: Emblem;
}

/**
 * Each rank adds one dot to its emblem and takes longer to reach than the one
 * before. Six dots joined two apart would draw a Star of David, so rank six
 * joins them another way. The last rank joins every dot to every other.
 */
export const RANKS: readonly Rank[] = (
  [
    ["Curious mind", 1, []],
    ["Clue catcher", 2, [1]],
    ["Pattern finder", 4, [1]],
    ["Connection maker", 7, [1, 2]],
    ["Aha expert", 11, [1, 2]],
    ["Code cracker", 18, [1, 3]],
    ["Word alchemist", 27, [3]],
    ["Lateral thinker", 40, [3]],
    ["Riddle sage", 60, [4]],
    ["Rebus master", 90, [3]],
    ["Grand master", 130, [4]],
    ["Mastermind", 180, [5]],
    ["Living legend", 250, [5]],
    ["The Rebuzzler", 365, [1, 2, 3, 4, 5, 6, 7]],
  ] as const
).map(([name, level, steps], position) => ({
  index: position + 1,
  name,
  level,
  emblem: { points: position + 1, steps },
}));

export function rankForLevel(level: number): Rank {
  return RANKS.filter((rank) => rank.level <= level).at(-1) ?? RANKS[0]!;
}
