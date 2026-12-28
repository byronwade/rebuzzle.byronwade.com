/**
 * Curriculum planner — build a daily GenerationBrief for Apex.
 */

import { AI_CONFIG } from "../../config";
import { loadAllAnswerKeys } from "../../learning/answer-registry";
import { getDifficultyLevelForScore } from "../difficulty-levels";
import { normalizeAnswerKey } from "../quality";
import type { TechniqueId } from "../technique-library";
import { loadDiversitySnapshot } from "./diversity-memory";
import { loadAnswerEloMap } from "./elo-store";
import { loadLearningDigest } from "./learning-context";
import { PHRASE_BANK, samplePhraseBank } from "./phrase-bank";
import { biasTechniquesBySolveRates, loadTechniqueSolveRates } from "./technique-calibration";
import type { GenerationBrief } from "./types";

export type CurriculumInput = {
  targetDifficulty: number;
  puzzleType?: string;
  theme?: string;
  category?: string;
  requireNovelty?: boolean;
  qualityThreshold?: number;
  candidateCount?: number;
  useLearningFeedback?: boolean;
};

/**
 * Assemble everything Eve needs before inventing: tier, diversity, phrases, learning.
 */
export async function buildGenerationBrief(input: CurriculumInput): Promise<GenerationBrief> {
  const level = getDifficultyLevelForScore(input.targetDifficulty);
  const qualityThreshold = input.qualityThreshold ?? AI_CONFIG.puzzleAgent.qualityThreshold;
  const minFunScore = AI_CONFIG.puzzleAgent.minFunScore;
  const candidateCount = input.candidateCount ?? AI_CONFIG.puzzleAgent.apex?.candidateCount ?? 3;

  const [diversity, learning, archiveKeys, techniqueCalibration, answerEloByKey] =
    await Promise.all([
      loadDiversitySnapshot({ lookbackDays: 45 }),
      input.useLearningFeedback === false
        ? Promise.resolve({
            enabled: false,
            avoidPatterns: [] as string[],
            preferPatterns: [] as string[],
            difficultyDriftNotes: [] as string[],
            sampleSize: 0,
            targetDifficultyDelta: 0,
            tooEasy: false,
            tooHard: false,
            medianSolveSeconds: null as number | null,
            solveRate: null as number | null,
          })
        : loadLearningDigest(),
      loadAllAnswerKeys(500),
      input.useLearningFeedback === false
        ? Promise.resolve({
            lookbackDays: 45,
            sampleSize: 0,
            rates: [],
            notes: [] as string[],
          })
        : loadTechniqueSolveRates({ lookbackDays: 45 }),
      input.useLearningFeedback === false
        ? Promise.resolve(new Map<string, number>())
        : loadAnswerEloMap({ limit: 500 }),
    ]);

  // Ban recent + full archive answers so retired puzzles still block reuse
  const banned = new Set([...diversity.bannedAnswerKeys, ...archiveKeys]);
  const overused = new Set(diversity.overusedTechniques);

  // Do not advertise a tier technique that has no fresh, curated answer
  // seed. The engine reserves seeds strictly by technique; filtering here
  // preserves diversity without silently pairing a positional slot with an
  // unrelated compound answer.
  const freshSeedTechniques = new Set(
    PHRASE_BANK.flatMap((entry) =>
      !entry.overused && entry.visualCues?.length && !banned.has(normalizeAnswerKey(entry.answer))
        ? entry.techniqueAffinity
        : []
    )
  );
  const supportedTierTechniques = level.techniques.filter((technique) =>
    freshSeedTechniques.has(technique as TechniqueId)
  ) as TechniqueId[];

  // Prefer underused techniques from this tier; avoid overused ones.
  // When players are finishing too quickly, bias toward harder techniques in-band.
  const harderBias = learning.tooEasy
    ? ([
        "false_lead_visual",
        "nested_homophone",
        "multi_layer_phonetic",
        "triple_layer_composition",
        "rare_but_fair_idiom",
      ] as TechniqueId[])
    : [];

  const supportedTierSet = new Set(supportedTierTechniques);
  const preferredTechniquesRaw = (
    [
      ...harderBias.filter((t) => supportedTierSet.has(t)),
      ...diversity.underusedTechniques.filter((t) => supportedTierSet.has(t as TechniqueId)),
      ...supportedTierTechniques.filter((t) => !overused.has(t)),
      ...supportedTierTechniques,
    ] as TechniqueId[]
  ).filter((t, i, arr) => arr.indexOf(t) === i) as TechniqueId[];

  const techniqueBias = biasTechniquesBySolveRates({
    preferredTechniques: preferredTechniquesRaw,
    rates: techniqueCalibration.rates,
    tooEasy: learning.tooEasy,
    tooHard: learning.tooHard,
  });
  const preferredTechniques = techniqueBias.techniques;

  const avoidTechniques = [
    ...diversity.overusedTechniques.filter((t) => supportedTierSet.has(t as TechniqueId)),
    ...(learning.tooEasy
      ? (["simple_compound", "obvious_emoji_sum"] as string[]).filter((t) =>
          supportedTierSet.has(t as TechniqueId)
        )
      : []),
  ];

  const phraseSuggestions = samplePhraseBank({
    targetDifficulty: input.targetDifficulty,
    preferredTechniques,
    bannedAnswerKeys: banned,
    recentCategories: diversity.recentCategories,
    theme: input.theme,
    category: input.category,
    limit: Math.max(8, candidateCount * 3),
    excludeOverused: true,
    requireVisualCuePlan: true,
  });

  const briefSummary = [
    `Tier ${level.label} (${level.min}–${level.max}), budget ${level.componentBudget.min}–${level.componentBudget.max}.`,
    input.targetDifficulty >= 7
      ? "Craft a daily worth returning to with a fresh perspective: at least two necessary, interacting inferences supported by visible clues, followed by a satisfying reinterpretation. Use a recognizable answer. Direct picture-name addition, obscure trivia, arbitrary letter changes and decorative extra steps do not qualify. Hints should progressively expose the mechanism without spoiling the answer immediately. Hours across a day is an editorial ambition, never a guaranteed solve time."
      : null,
    `Prefer techniques: ${preferredTechniques.slice(0, 4).join(", ")}.`,
    avoidTechniques.length
      ? `Avoid overused/too-easy techniques: ${avoidTechniques.slice(0, 4).join(", ")}.`
      : "Technique diversity looks healthy.",
    `Fresh answer seeds with explicit visual cue plans cover ${supportedTierTechniques.length}/${level.techniques.length} techniques in this tier.`,
    `Ban ${banned.size} archived+recent answers (never reuse).`,
    phraseSuggestions.length
      ? `Answer-first candidates available for grounded composition: ${phraseSuggestions
          .slice(0, 4)
          .map((p) => p.answer)
          .join("; ")}.`
      : "No answer-first candidates are available; Apex must fail closed and use the validated reserve inventory.",
    learning.enabled && learning.difficultyDriftNotes.length
      ? `Self-learning: ${learning.difficultyDriftNotes.slice(0, 2).join("; ")}.`
      : null,
    learning.enabled && learning.avoidPatterns.length
      ? `Learning avoid: ${learning.avoidPatterns.slice(0, 3).join("; ")}.`
      : null,
    learning.enabled && learning.preferPatterns.length
      ? `Learning prefer: ${learning.preferPatterns.slice(0, 3).join("; ")}.`
      : null,
    techniqueBias.notes[0] ?? techniqueCalibration.notes[0] ?? null,
    answerEloByKey.size ? `Pairwise answer Elo loaded for ${answerEloByKey.size} keys.` : null,
    learning.targetDifficultyDelta !== 0
      ? `Applied difficulty delta: ${learning.targetDifficultyDelta > 0 ? "+" : ""}${learning.targetDifficultyDelta}.`
      : null,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    targetDifficulty: input.targetDifficulty,
    tierLabel: level.label,
    puzzleType: input.puzzleType ?? "rebus",
    theme: input.theme,
    category: input.category,
    componentBudget: level.componentBudget,
    preferredTechniques,
    avoidTechniques,
    phraseSuggestions,
    diversity: { ...diversity, bannedAnswerKeys: [...banned] },
    learning,
    techniqueRates: techniqueCalibration.rates,
    answerEloByKey,
    qualityThreshold,
    minFunScore,
    minRubricOverall: AI_CONFIG.puzzleAgent.apex?.minRubricOverall ?? 78,
    candidateCount,
    requireNovelty: input.requireNovelty !== false,
    briefSummary,
  };
}
