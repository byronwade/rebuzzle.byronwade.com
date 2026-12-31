import { getDifficultyLevelForScore } from "../../difficulty-levels";
import { normalizeAnswerKey } from "../../quality";
import { answerSeedCuePlanIssues, missingAnswerSeedCues } from "../answer-seed-cues";
import { PHRASE_BANK, samplePhraseBank } from "../phrase-bank";

const options = {
  targetDifficulty: 8,
  preferredTechniques: getDifficultyLevelForScore(8).techniques,
  bannedAnswerKeys: new Set<string>(),
  requireVisualCuePlan: true,
  excludeOverused: true,
  limit: 8,
};

describe("daily variety", () => {
  it("rotates underrepresented categories and honors editorial focus", () => {
    const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      const focus = { ...options, preferredTechniques: ["triple_layer_composition"], limit: 1 };
      const [first] = samplePhraseBank(focus);
      const [next] = samplePhraseBank({
        ...focus,
        recentCategories: [{ id: first!.category, count: 20 }],
      });
      expect(next!.category).not.toBe(first!.category);
      const [requested] = samplePhraseBank({
        ...focus,
        category: first!.category,
        recentCategories: [{ id: first!.category, count: 20 }],
      });
      expect(requested!.category).toBe(first!.category);
    } finally {
      random.mockRestore();
    }
  });

  it("gives the planner valid, bounded ingredients even when repetition is intentional", () => {
    const fresh = PHRASE_BANK.filter((e) => e.difficultyHint >= 7 && !e.overused && e.visualCues);
    for (const entry of fresh) {
      expect(entry.visualCues!.length).toBeLessThanOrEqual(8);
      expect(answerSeedCuePlanIssues(entry.visualCues)).toEqual([]);
    }
  });

  it("provides at least four grounded, on-tier options per expert technique", () => {
    for (const technique of options.preferredTechniques) {
      const inventory = PHRASE_BANK.filter(
        (entry) =>
          !entry.overused &&
          entry.difficultyHint >= 8 &&
          entry.visualCues?.length &&
          entry.techniqueAffinity.some((t) => t === technique)
      );
      expect(
        new Set(inventory.map((e) => normalizeAnswerKey(e.answer))).size
      ).toBeGreaterThanOrEqual(4);
    }
  });

  it("does not let one visible layer satisfy two required occurrences", () => {
    const eye = { kind: "catalog", concept: "eye", role: "phonetic-anchor" } as const;
    const layer = { kind: "pictogram", concept: "eye", emojiFallback: "👁" } as const;
    const visual = {
      styleId: "ink-pictogram-v1",
      mode: "composed",
      layout: "row",
      layers: [layer, { kind: "text", content: "TO", emphasis: "normal" }],
      unicodeFallback: "👁 TO",
    } as const;
    expect(
      missingAnswerSeedCues({ visual: { ...visual, layers: [...visual.layers] }, cues: [eye, eye] })
    ).toEqual(["Missing catalog cue eye"]);
    expect(
      missingAnswerSeedCues({
        visual: { ...visual, layers: [...visual.layers, layer] },
        cues: [eye, eye],
      })
    ).toEqual([]);
  });

  it("honors zero capacity, archive exclusions, and technique compatibility", () => {
    expect(samplePhraseBank({ ...options, limit: 0 })).toEqual([]);
    const result = samplePhraseBank({
      ...options,
      bannedAnswerKeys: new Set(["ontheclock", "oncloudnine"]),
    });
    expect(result).toHaveLength(8);
    expect(new Set(result.map((e) => normalizeAnswerKey(e.answer))).size).toBe(result.length);
    expect(result.map((e) => normalizeAnswerKey(e.answer))).not.toContain("oncloudnine");
    expect(
      result.every((e) => e.techniqueAffinity.some((t) => options.preferredTechniques.includes(t)))
    ).toBe(true);
  });
});
