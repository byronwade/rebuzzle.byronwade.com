const generateText = jest.fn();
const enforceQuota = jest.fn().mockResolvedValue(undefined);
const workersAiModel = jest.fn((modelId: string) => ({ modelId }));

jest.mock("ai", () => ({
  generateText,
  streamText: jest.fn(),
  Output: { object: jest.fn((value) => value) },
}));
jest.mock("agents/models/ai-sdk", () => ({
  createAI: jest.fn(() => workersAiModel),
}));
jest.mock("../quota-manager", () => ({ enforceQuota }));
jest.mock("../binding", () => ({
  getWorkersAiBinding: () => ({ run: jest.fn() }),
  isWorkersAiAvailable: () => true,
}));

import { z } from "zod";
import { generateAIObject, generateAIText, withRetry } from "../client";

describe("AI client hard budget behavior", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    enforceQuota.mockResolvedValue(undefined);
  });

  it("does not try fallback models after a spending-cap response", async () => {
    generateText.mockRejectedValue({
      data: {
        error: {
          type: "quota_for_entity_exceeded",
          message: "API key budget exceeded. Current spend: $10.40, limit: $10.00.",
        },
      },
    });

    await expect(generateAIText({ prompt: "test", modelType: "smart" })).rejects.toMatchObject({
      code: "AI_BUDGET_EXCEEDED",
    });
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("honors an explicit structured-output model without fallback", async () => {
    generateText.mockRejectedValue(new Error("model not found"));
    await expect(
      generateAIObject({
        prompt: "test",
        modelId: "openai/gpt-5.4",
        schema: z.object({ ok: z.boolean() }),
      })
    ).rejects.toThrow();
    expect(workersAiModel).toHaveBeenCalledWith("@cf/zai-org/glm-4.7-flash");
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it("does not locally retry a nested spending-cap response", async () => {
    const operation = jest.fn().mockRejectedValue({
      lastError: { error: { type: "quota_for_entity_exceeded" } },
    });

    await expect(withRetry(operation, 3)).rejects.toMatchObject({
      code: "AI_BUDGET_EXCEEDED",
    });
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("disables SDK retries and tags Workers AI spend by operation", async () => {
    generateText.mockResolvedValue({
      text: "ok",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      finishReason: "stop",
    });

    await generateAIText({ prompt: "test", operation: "puzzle-critique" });

    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        maxRetries: 0,
        providerOptions: {
          cloudflare: {
            metadata: {
              app: "rebuzzle",
              operation: "puzzle-critique",
            },
          },
        },
      })
    );
  });
});
