import { evaluatePublishGates } from "../quality";

/**
 * Host-path integration: cue-plan preflight must fail closed before ToolLoop spend,
 * and successful preflight must seed the prompt + authoritative board fallback.
 */

const generate = jest.fn();
const generateMechanismPlan = jest.fn();
const composeMechanismPlan = jest.fn();
jest.mock("../apex/mechanism-plan", () => ({
  generateMechanismPlan: (...args: unknown[]) => generateMechanismPlan(...args),
  composeMechanismPlan: (...args: unknown[]) => composeMechanismPlan(...args),
}));
const ToolLoopAgent = jest.fn();
const preflightComposeAnswerSeedCuePlan = jest.fn();
const assertWorkersAIConfigured = jest.fn();
const enforceQuota = jest.fn(async () => undefined);

jest.mock("ai", () => ({
  Output: { object: jest.fn(() => ({})) },
  ToolLoopAgent: jest.fn().mockImplementation(function MockToolLoopAgent(
    this: unknown,
    options: unknown
  ) {
    ToolLoopAgent(options);
    return {
      generate: (...args: unknown[]) => generate(options, ...args),
    };
  }),
  stepCountIs: jest.fn(() => () => false),
}));
jest.mock("../../client", () => ({
  assertWorkersAIConfigured: (...args: unknown[]) => assertWorkersAIConfigured(...args),
  getWorkersAI: jest.fn(() => jest.fn(() => "mock-model")),
  getWorkersAIModelChain: jest.fn(() => []),
  workersAiLanguageModel: jest.fn(() => "mock-model"),
}));
jest.mock("../../config", () => ({
  AI_CONFIG: {
    puzzleAgent: {
      model: "test/model",
      qualityThreshold: 74,
      minFunScore: 68,
      maxAttempts: 1,
      maxSteps: 8,
    },
    generation: { temperature: { creative: 0.7 }, maxTokens: { blog: 1000 } },
    timeouts: { agent: 1000 },
  },
  resolveWorkersAiModelId: (modelId: string) => modelId,
}));
jest.mock("../../errors", () => ({
  isHardAIBudgetError: jest.fn(() => false),
  parseAIError: jest.fn((error) => error),
}));
jest.mock("../../quota-manager", () => ({
  enforceQuota: (...args: unknown[]) => enforceQuota(...args),
}));
jest.mock("../authoritative-draft", () => {
  const actual = jest.requireActual(
    "../authoritative-draft"
  ) as typeof import("../authoritative-draft");
  return {
    ...actual,
  };
});
jest.mock("../apex/near-miss-stress", () => ({
  evaluateNearMissStress: jest.fn(() => ({ ok: true, issues: [], nearMisses: [] })),
}));
jest.mock("../difficulty-levels", () => ({
  getDifficultyLevelForScore: jest.fn(() => ({
    label: "Hard",
    min: 4,
    max: 6,
    target: 5,
    techniques: ["simple_compound"],
    componentBudget: { min: 1, max: 4 },
  })),
}));
jest.mock("../quality", () => ({
  evaluatePublishGates: jest.fn(() => ({
    ok: true,
    reasons: [],
    scores: { overall: 90, fun: 80 },
  })),
  normalizeAnswerKey: (answer: string) => answer.toLowerCase().replace(/[^a-z0-9]/g, ""),
}));
jest.mock("../schemas", () => ({
  normalizePuzzleAgentDraft: jest.fn((output) => output),
  PuzzleAgentDraftSchema: {},
}));
jest.mock("../tool-impl", () => ({
  calibratePuzzleDifficulty: jest.fn(async () => ({
    calibratedDifficulty: 5,
    inBand: true,
    difficultyLevel: "Hard",
  })),
  checkUniqueness: jest.fn(async () => ({ isUnique: true, uniquenessScore: 90 })),
  fingerprintCandidate: jest.fn(() => "fingerprint"),
  scorePuzzleQuality: jest.fn(async () => ({
    scores: { overall: 90, fun: 80 },
    analysis: { strengths: [], weaknesses: [], improvements: [], verdict: "good" },
    detailedFeedback: "ok",
  })),
  stressTestSolvability: jest.fn(() => ({ solvable: true, reasons: [] })),
}));
jest.mock("../tools", () => ({ puzzleAgentTools: { compose_puzzle_visual: {} } }));
jest.mock("../apex/cue-plan-preflight", () => ({
  preflightComposeAnswerSeedCuePlan: (...args: unknown[]) =>
    preflightComposeAnswerSeedCuePlan(...args),
}));
jest.mock("../visual/composition", () => ({
  PuzzleVisualSchema: { safeParse: jest.fn((visual) => ({ success: true, data: visual })) },
}));
jest.mock("../visual/critique-board", () => ({
  recognizePuzzleBoard: jest.fn(async () => ({ ok: true, confidence: 0.9 })),
}));
jest.mock("../visual/publication-assets", () => ({
  verifyPublicationAssets: jest.fn(async () => ({ ok: true })),
}));
jest.mock("../semantic-alignment", () => ({
  evaluateSemanticAlignment: jest.fn(() => ({
    ok: true,
    rule: "ok",
    blockers: [],
    warnings: [],
    score: 1,
  })),
}));
jest.mock("../apex/player-sim", () => ({
  applyPlayerSimHeuristics: jest.fn((sim) => sim),
  playerSimPublishBlockers: jest.fn(() => []),
  simulatePlayerSolve: jest.fn(async () => ({
    firstWrongParses: [],
    likelySolvePath: "ok",
    hintUnlockOrderLooksFair: true,
    unfairReasons: [],
    estimatedSolveRate: 0.5,
    confidence: 0.9,
  })),
}));
jest.mock("../apex/blind-solve-consensus", () => ({
  toPlayabilityEvidence: jest.fn(() => undefined),
}));

import { runPuzzleAgentGeneration } from "../run-generation";

const cuePlan = [
  { kind: "catalog" as const, concept: "key", role: "word-part" as const },
  { kind: "text" as const, content: "BOARD", role: "word-part" as const },
];

const preflightVisual = {
  styleId: "ink-pictogram-v1",
  mode: "composed",
  layout: "row",
  unicodeFallback: "🔑 BOARD",
  layers: [
    {
      kind: "pictogram",
      concept: "key",
      emojiFallback: "🔑",
      svg: "<svg />",
      source: "catalog",
    },
    { kind: "text", content: "BOARD", emphasis: "normal" },
  ],
};

describe("runPuzzleAgentGeneration cue-plan preflight integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    preflightComposeAnswerSeedCuePlan.mockResolvedValue({
      ok: true,
      stage: "cue-presence",
      issues: [],
      inspection: { ready: true, issues: [], missingOnBoard: [], layerPlan: [], plan: "" },
      composition: { issues: [], visual: preflightVisual },
    });
    generate.mockImplementation(async (_options: unknown, request?: { prompt?: string }) => {
      // Model returns a draft but never calls compose — host preflight board must still win.
      return {
        output: {
          puzzle: {
            rebusPuzzle: "ignored",
            answer: "keyboard",
            difficulty: 5,
            difficultyLevel: "Hard",
            explanation: "key + board",
            category: "compound",
            hints: ["compound", "objects", "starts with K"],
            techniqueId: "simple_compound",
            visual: preflightVisual,
          },
        },
        prompt: request?.prompt,
      };
    });
  });

  it("rejects invalid catalog cues before preflight or invent spend", async () => {
    await expect(
      runPuzzleAgentGeneration({
        targetDifficulty: 5,
        answerSeed: "mystery box",
        answerSeedCuePlan: [{ kind: "catalog", concept: "box", role: "word-part" }],
        maxAttempts: 1,
        modelChainLimit: 1,
      })
    ).rejects.toThrow(/Invalid answer-seed cue contract/i);

    expect(preflightComposeAnswerSeedCuePlan).not.toHaveBeenCalled();
    expect(ToolLoopAgent).not.toHaveBeenCalled();
    expect(assertWorkersAIConfigured).not.toHaveBeenCalled();
  });

  it("fails closed before Workers AI/ToolLoop when cue-plan preflight rejects", async () => {
    // Cue plan must pass catalog validation first — then host preflight rejects composition.
    preflightComposeAnswerSeedCuePlan.mockResolvedValue({
      ok: false,
      stage: "composition",
      issues: ["Cue-plan composition produced an empty board"],
      inspection: {
        ready: false,
        issues: ["composition failed"],
        missingOnBoard: [],
        layerPlan: [],
        plan: "",
      },
      composition: null,
    });

    await expect(
      runPuzzleAgentGeneration({
        targetDifficulty: 5,
        answerSeed: "keyboard",
        answerSeedCuePlan: cuePlan,
        maxAttempts: 1,
        modelChainLimit: 1,
      })
    ).rejects.toThrow(/Cue-plan preflight failed/i);

    expect(preflightComposeAnswerSeedCuePlan).toHaveBeenCalled();
    expect(ToolLoopAgent).not.toHaveBeenCalled();
    expect(assertWorkersAIConfigured).not.toHaveBeenCalled();
    expect(enforceQuota).not.toHaveBeenCalled();
  });

  it("preserves explicit score feedback eligibility on a rejected draft", async () => {
    jest.mocked(evaluatePublishGates).mockReturnValueOnce({
      ok: false,
      reason: "Calibrated difficulty outside band",
      qualityFeedbackEligible: true,
    });
    await expect(
      runPuzzleAgentGeneration({
        targetDifficulty: 5,
        answerSeed: "keyboard",
        answerSeedCuePlan: cuePlan,
        preferredTechniques: ["simple_compound"],
        maxAttempts: 1,
        modelChainLimit: 1,
        deferRenderedEvaluation: true,
      })
    ).rejects.toMatchObject({ qualityFeedbackEligible: true });
  });

  it("injects host preflight layers into the invent prompt and uses them as board fallback", async () => {
    const result = await runPuzzleAgentGeneration({
      targetDifficulty: 5,
      answerSeed: "keyboard",
      answerSeedCuePlan: cuePlan,
      preferredTechniques: ["simple_compound"],
      maxAttempts: 1,
      modelChainLimit: 1,
      deferRenderedEvaluation: true,
    });

    expect(preflightComposeAnswerSeedCuePlan).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: "keyboard",
        cues: cuePlan,
      })
    );
    expect(ToolLoopAgent).toHaveBeenCalled();
    const generateArgs = generate.mock.calls[0]?.[1] as { prompt: string };
    expect(generateArgs?.prompt).toMatch(/HOST CUE-PLAN PREFLIGHT/i);
    expect(generateArgs?.prompt).toMatch(/pictogram:key/);
    expect(generateArgs?.prompt).toMatch(/text:BOARD/);
    expect(result.puzzle.answer).toBe("keyboard");
    expect(result.puzzle.visual.layers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "pictogram", concept: "key" }),
        expect.objectContaining({ kind: "text", content: "BOARD" }),
      ])
    );
  });

  it("ignores invent restructuring and keeps the host preflight board", async () => {
    generate.mockImplementation(
      async (options: {
        onToolExecutionEnd?: (event: {
          toolCall: { toolName: string; input: { answer?: string } };
          toolOutput: { type: string; output: { visual: unknown } };
        }) => void;
      }) => {
        options.onToolExecutionEnd?.({
          toolCall: {
            toolName: "compose_puzzle_visual",
            input: { answer: "keyboard" },
          },
          toolOutput: {
            type: "tool-result",
            output: {
              visual: {
                styleId: "ink-pictogram-v1",
                mode: "composed",
                layout: "stack",
                unicodeFallback: "🔑",
                layers: [
                  {
                    kind: "pictogram",
                    concept: "key",
                    emojiFallback: "🔑",
                    svg: "<svg id='invent' />",
                    source: "catalog",
                  },
                ],
              },
            },
          },
        });
        return {
          output: {
            puzzle: {
              rebusPuzzle: "🔑",
              answer: "keyboard",
              difficulty: 5,
              difficultyLevel: "Hard",
              explanation: "key + board",
              category: "compound",
              hints: ["compound", "objects", "starts with K"],
              techniqueId: "simple_compound",
              visual: preflightVisual,
            },
          },
        };
      }
    );

    const result = await runPuzzleAgentGeneration({
      targetDifficulty: 5,
      answerSeed: "keyboard",
      answerSeedCuePlan: cuePlan,
      preferredTechniques: ["simple_compound"],
      maxAttempts: 1,
      modelChainLimit: 1,
      deferRenderedEvaluation: true,
    });

    expect(result.puzzle.visual.layout).toBe("row");
    expect(result.puzzle.visual.layers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "pictogram", concept: "key" }),
        expect.objectContaining({ kind: "text", content: "BOARD" }),
      ])
    );
    expect(generateArgsPromptMentionsStructureLock()).toBe(true);
  });
});

function generateArgsPromptMentionsStructureLock(): boolean {
  const generateArgs = generate.mock.calls[0]?.[1] as { prompt: string };
  return /Do not restructure layers/i.test(generateArgs?.prompt ?? "");
}

describe("approved mechanism planning in the production generator", () => {
  const plannedVisual = {
    ...preflightVisual,
    layout: "stack",
    layers: preflightVisual.layers.map((l) =>
      l.kind === "text" ? { ...l, emphasis: "large" } : l
    ),
  };
  const plannedHints = [
    "Look at the larger word.",
    "The object's name connects with that word.",
    "Combine the object and the named surface.",
  ];
  beforeEach(() => {
    jest.clearAllMocks();
    generateMechanismPlan.mockResolvedValue({
      techniqueId: "spatial_preposition_play",
      explanation: "Approved structural explanation",
      hints: plannedHints,
    });
    composeMechanismPlan.mockResolvedValue({ visual: plannedVisual, issues: [] });
    generate.mockResolvedValue({
      output: {
        puzzle: {
          answer: "keyboard",
          rebusPuzzle: "ignored",
          difficulty: 7,
          difficultyLevel: "Evil",
          techniqueId: "simple_compound",
          explanation: "discarded",
          hints: ["discarded"],
          category: "compound",
          visual: preflightVisual,
        },
      },
    });
  });
  it("uses the approved arrangement and hint ladder, instead of deterministic preflight or draft drift", async () => {
    const result = await runPuzzleAgentGeneration({
      targetDifficulty: 7,
      answerSeed: "keyboard",
      answerSeedCuePlan: cuePlan,
      mechanismPlanning: true,
      deferRenderedEvaluation: true,
      maxAttempts: 1,
    });
    expect(result.puzzle.visual.layout).toBe("stack");
    expect(result.puzzle.visual.layers[1]).toMatchObject({ emphasis: "large" });
    expect(result.puzzle.hints).toEqual(plannedHints);
    expect(result.puzzle.explanation).toBe("Approved structural explanation");
    expect(result.puzzle.techniqueId).toBe("spatial_preposition_play");
    expect(preflightComposeAnswerSeedCuePlan).not.toHaveBeenCalled();
    expect(generateMechanismPlan).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0]?.[1]?.prompt).toContain("APPROVED MECHANISM");
  });
  it("does not force seed labels back onto the approved mechanism", async () => {
    const suggestedCues = [
      ...cuePlan,
      { kind: "text" as const, content: "REPEAT", role: "structural-anchor" as const },
      { kind: "text" as const, content: "OVER", role: "structural-anchor" as const },
    ];
    const result = await runPuzzleAgentGeneration({
      targetDifficulty: 7,
      answerSeed: "keyboard",
      answerSeedCuePlan: suggestedCues,
      mechanismPlanning: true,
      deferRenderedEvaluation: true,
      maxAttempts: 1,
    });
    expect(result.puzzle.visual).toEqual(plannedVisual);
    expect(generate.mock.calls[0]?.[1]?.prompt).not.toContain("MANDATORY ANSWER-SEED CUE CONTRACT");
  });
  it("still rejects missing original cues on the legacy path", async () => {
    preflightComposeAnswerSeedCuePlan.mockResolvedValue({
      ok: true,
      composition: { visual: preflightVisual },
    });
    await expect(
      runPuzzleAgentGeneration({
        targetDifficulty: 7,
        answerSeed: "keyboard",
        answerSeedCuePlan: [
          ...cuePlan,
          { kind: "text", content: "REPEAT", role: "structural-anchor" },
        ],
        mechanismPlanning: false,
        deferRenderedEvaluation: true,
        maxAttempts: 1,
      })
    ).rejects.toThrow(/Missing text cue REPEAT/);
  });
  it("stops before composition and invention when planning rejects unsupported structure", async () => {
    generateMechanismPlan.mockRejectedValue(new Error("Invalid mechanism plan: unsupported layer"));
    await expect(
      runPuzzleAgentGeneration({
        targetDifficulty: 7,
        answerSeed: "keyboard",
        answerSeedCuePlan: cuePlan,
        mechanismPlanning: true,
        maxAttempts: 2,
      })
    ).rejects.toThrow(/Invalid mechanism plan/);
    expect(generateMechanismPlan).toHaveBeenCalledTimes(1);
    expect(composeMechanismPlan).not.toHaveBeenCalled();
    expect(ToolLoopAgent).not.toHaveBeenCalled();
  });
  it("does not repeat planning when the downstream agent retries", async () => {
    generate.mockResolvedValueOnce({ output: undefined });
    const result = await runPuzzleAgentGeneration({
      targetDifficulty: 7,
      answerSeed: "keyboard",
      answerSeedCuePlan: cuePlan,
      mechanismPlanning: true,
      deferRenderedEvaluation: true,
      maxAttempts: 2,
    });
    expect(result.puzzle.visual.layout).toBe("stack");
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generateMechanismPlan).toHaveBeenCalledTimes(1);
    expect(composeMechanismPlan).toHaveBeenCalledTimes(1);
  });
  it("passes the previous board and critique into the one authorized replan", async () => {
    await runPuzzleAgentGeneration({
      targetDifficulty: 7,
      answerSeed: "keyboard",
      answerSeedCuePlan: cuePlan,
      mechanismPlanning: true,
      mechanismPreviousVisual: preflightVisual as never,
      repairMode: "critique-locked",
      revisionInstructions: ["Use size to defeat the literal reading"],
      deferRenderedEvaluation: true,
      maxAttempts: 1,
    });
    expect(generateMechanismPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        previousVisual: preflightVisual,
        revisionInstructions: ["Use size to defeat the literal reading"],
      })
    );
    expect(generateMechanismPlan).toHaveBeenCalledTimes(1);
  });
});
