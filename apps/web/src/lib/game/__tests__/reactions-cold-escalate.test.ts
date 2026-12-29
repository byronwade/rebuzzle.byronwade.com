import { buildGuessReaction } from "../reactions";

const guess = { correct: false, similarity: 10, attemptsLeft: 2, guess: "banana split" };

describe("Eve’s instant feedback", () => {
  it("offers a fresh angle on repeated misses, without mocking a player", () => {
    for (let i = 0; i < 40; i++) {
      const input = { ...guess, guess: `idea ${i}` };
      const first = buildGuessReaction(input);
      const second = buildGuessReaction({ ...input, consecutiveCold: 1 });
      expect(second.tier).toBe("cold");
      expect(second.line).not.toBe(first.line);
      expect(first.line + second.line).not.toMatch(
        /wrong|accuracy|impressively|cold streak|misses|swing at nothing|time.s up/i
      );
    }
  });

  it.each([
    [10, "cold"],
    [45, "warm"],
    [75, "close"],
  ] as const)(
    "keeps the %s band when the scored round ends but play continues",
    (similarity, tier) => {
      const input = { ...guess, attemptsLeft: 0, similarity, canContinue: true };
      expect(buildGuessReaction(input).tier).toBe(tier);
      expect(buildGuessReaction({ ...input, canContinue: false }).tier).toBe("out");
      expect(buildGuessReaction({ ...input, correct: true }).tier).toBe("correct");
    }
  );
});
