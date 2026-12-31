/**
 * Difficulty Utility Functions
 *
 * Maps numeric difficulty (1–10) to canonical tiers shared with the Eve agent.
 * Tiers are non-overlapping: Hard 4–5 · Difficult 6 · Evil 7 · Impossible 8–9
 */

/** Human-readable difficulty tier names */
export type DifficultyName = "Hard" | "Difficult" | "Evil" | "Impossible";

interface DifficultyRange {
  min: number;
  max: number;
}

export interface DifficultyInfo {
  level: number;
  name: DifficultyName;
  description: string;
}

export interface GroupedDifficultyInfo {
  name: DifficultyName;
  levels: number[];
  description: string;
  accentClass: string;
}

/** The only copy: the puzzle maker reads it from here, so players don't download its settings. */
export const DIFFICULTY_RANGES: Record<Lowercase<DifficultyName>, DifficultyRange> = {
  hard: { min: 4, max: 5 },
  difficult: { min: 6, max: 6 },
  evil: { min: 7, max: 7 },
  impossible: { min: 8, max: 9 },
};

const DESCRIPTIONS: Record<DifficultyName, string> = {
  Hard: "Clever but fair — one clear idea with a light twist",
  Difficult: "Second-look composition — parts lock together",
  Evil: "Lateral thinking — the obvious reading is a trap",
  Impossible: "Dense expert mode — still fair with the hint ladder",
};

/**
 * Tailwind-friendly accent classes per tier (play UI).
 *
 * The four tiers walk the brand's own gradient stops in order — develop blue,
 * ship amber, preview pink, then the polarity-flipped ink band for the top
 * tier. No tier introduces a colour that isn't already in the system.
 */
export const DIFFICULTY_ACCENTS: Record<
  DifficultyName,
  { badge: string; glow: string; dot: string }
> = {
  Hard: {
    badge: "border-link/25 bg-link/10 text-link",
    glow: "",
    dot: "bg-link",
  },
  Difficult: {
    badge: "border-warning/30 bg-warning/10 text-warning",
    glow: "",
    dot: "bg-warning",
  },
  Evil: {
    badge: "border-destructive/30 bg-destructive/10 text-destructive",
    glow: "",
    dot: "bg-destructive",
  },
  Impossible: {
    badge: "border-transparent bg-foreground text-background",
    glow: "",
    dot: "bg-brand",
  },
};

export function getDifficultyName(difficulty: number | string | undefined): DifficultyName {
  const ranges = DIFFICULTY_RANGES;

  if (typeof difficulty === "string") {
    if (difficulty === "easy" || difficulty === "medium" || difficulty === "hard") {
      return "Hard";
    }
    const num = Number.parseInt(difficulty, 10);
    if (Number.isNaN(num)) return "Hard";
    difficulty = num;
  }

  if (typeof difficulty !== "number" || difficulty < 1) return "Hard";

  if (difficulty >= ranges.impossible.min) return "Impossible";
  if (difficulty >= ranges.evil.min && difficulty <= ranges.evil.max) return "Evil";
  if (difficulty >= ranges.difficult.min && difficulty <= ranges.difficult.max) {
    return "Difficult";
  }
  if (difficulty >= ranges.hard.min && difficulty <= ranges.hard.max) return "Hard";
  if (difficulty < ranges.hard.min) return "Hard";
  return "Impossible";
}

export function getDifficultyDescription(name: DifficultyName): string {
  return DESCRIPTIONS[name];
}

function getDailyDifficulties(): DifficultyInfo[] {
  const dailyLevels = [4, 5, 6, 7, 8];
  return dailyLevels.map((level) => {
    const name = getDifficultyName(level);
    return { level, name, description: getDifficultyDescription(name) };
  });
}

export function getGroupedDailyDifficulties(): GroupedDifficultyInfo[] {
  const order: DifficultyName[] = ["Hard", "Difficult", "Evil", "Impossible"];

  return order.map((name) => {
    const range = DIFFICULTY_RANGES[name.toLowerCase() as Lowercase<DifficultyName>];
    const levels: number[] = [];
    for (let i = range.min; i <= range.max; i++) levels.push(i);
    return {
      name,
      levels,
      description: getDifficultyDescription(name),
      accentClass: DIFFICULTY_ACCENTS[name].badge,
    };
  });
}

export function getAchievementDifficultyCategory(
  difficultyLevel: number
): "easy" | "medium" | "hard" {
  if (difficultyLevel <= 5) return "easy";
  if (difficultyLevel <= 7) return "medium";
  return "hard";
}
