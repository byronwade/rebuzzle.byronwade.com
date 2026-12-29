/**
 * Guess reactions.
 *
 * Eve reacts to every guess the moment it lands. The reaction is computed
 * server-side from the similarity score the validator already produces, so the
 * client never needs the answer to know how badly it missed.
 *
 * These lines are the floor, not the ceiling: /api/puzzles/quip streams a
 * written-fresh line over the top when the model is available — including a
 * closing win/loss riff before chat locks. If it isn't, these stand on their
 * own and nobody can tell the difference.
 */

export type ReactionTier = "correct" | "close" | "warm" | "cold" | "out";

export interface GuessReaction {
  tier: ReactionTier;
  line: string;
}

interface ReactionInput {
  correct: boolean;
  /** 0–100 similarity from the answer validator. */
  similarity: number;
  attemptsLeft: number;
  /** Scored turns can run out while the daily board remains playable. */
  canContinue?: boolean;
  guess: string;
  /** Prior consecutive cold misses this session (before this guess). */
  consecutiveCold?: number;
}

/** Keep the first read brief. Later misses offer a change of perspective. */
const LINES: Record<ReactionTier, readonly string[]> = {
  correct: [
    "There it is. Everything fits.",
    "You found the connection!",
    "That’s the one. Nicely spotted.",
    "Exactly. Now it’s hard to unsee.",
    "You put it together.",
  ],
  close: [
    "Very close. Try a small change.",
    "You’re almost there. Say it once more.",
    "Close! Listen to how the whole thing sounds.",
    "Just a little turn from here.",
    "One more pass. You’re almost there.",
  ],
  warm: [
    "Getting warmer. Hold on to that idea.",
    "Something fits here. Try another version.",
    "Warm. What else could fit?",
    "There’s a connection worth keeping.",
  ],
  cold: [
    "Try a different angle.",
    "Give it another look.",
    "Let’s try a fresh reading.",
    "Think of another way to say it.",
    "What jumps out on a second look?",
  ],
  out: [
    "That’s the round. Let’s unpack it.",
    "Here’s how the pieces fit.",
    "Let’s look at the solution together.",
  ],
};

const FRESH_ANGLES: readonly string[] = [
  "Start with the detail you noticed last.",
  "Try saying the clues out loud.",
  "Zoom out. What do the clues have in common?",
  "Try another meaning for one of the clues.",
  "Read it slowly, one piece at a time.",
];

/** Stable small hash so the same guess always gets the same line. */
function hash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function getReactionTier({
  correct,
  similarity,
  attemptsLeft,
  canContinue,
}: Omit<ReactionInput, "guess" | "consecutiveCold">): ReactionTier {
  if (correct) return "correct";
  if (!canContinue && attemptsLeft <= 0) return "out";
  if (similarity >= 70) return "close";
  if (similarity >= 40) return "warm";
  return "cold";
}

export function buildGuessReaction(input: ReactionInput): GuessReaction {
  const tier = getReactionTier(input);
  const changeAngle = tier === "cold" && (input.consecutiveCold ?? 0) >= 1;
  const pool = changeAngle ? FRESH_ANGLES : LINES[tier];
  const line = pool[hash(input.guess.toLowerCase()) % pool.length] ?? pool[0];
  return { tier, line: line as string };
}

/** Tone mapping for the thread UI — the four bands the surface knows about. */
export const REACTION_TONE: Record<ReactionTier, "positive" | "warning" | "neutral" | "negative"> =
  {
    correct: "positive",
    close: "warning",
    warm: "warning",
    cold: "neutral",
    out: "negative",
  };
