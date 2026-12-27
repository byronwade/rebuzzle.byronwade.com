/**
 * Embeddings Service Unit Tests
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockEmbed = jest.fn();
const mockEmbeddingModel = { id: "@cf/baai/bge-m3" };
const mockEmbeddingModelFactory = jest.fn(() => mockEmbeddingModel);
const mockGetAIProvider = jest.fn(() => ({
  getName: jest.fn(() => "workers-ai"),
}));
const mockWithRetry = jest.fn(async (fn: () => unknown) => fn());

jest.mock("ai", () => ({
  embed: (...args: unknown[]) => mockEmbed(...args),
}));

jest.mock("@/ai/client", () => ({
  getAIProvider: () => mockGetAIProvider(),
  getWorkersAI: () => ({ embedding: mockEmbeddingModelFactory }),
  withRetry: (fn: () => unknown) => mockWithRetry(fn),
}));

jest.mock("@/ai/config", () => ({
  AI_CONFIG: {
    embeddings: { workersAi: "@cf/baai/bge-m3" },
  },
  resolveWorkersAiModelId: (modelId: string) => modelId,
}));

import {
  generateEmbedding,
  generateEmbeddingsBatch,
  generatePuzzleEmbedding,
  isEmbeddingAvailable,
} from "../embeddings";

describe("Embeddings Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAIProvider.mockReturnValue({
      getName: jest.fn(() => "workers-ai"),
    });
  });

  describe("generateEmbedding", () => {
    it("should throw error for empty text", async () => {
      await expect(generateEmbedding("")).rejects.toThrow("Text cannot be empty");
      await expect(generateEmbedding("   ")).rejects.toThrow("Text cannot be empty");
    });

    it("should generate an embedding through the configured Workers AI model", async () => {
      const embedding = new Array(768).fill(0).map((_, index) => index / 768);
      mockEmbed.mockResolvedValue({ embedding });

      const result = await generateEmbedding("test puzzle");

      expect(result).toEqual(embedding);
      expect(mockEmbeddingModelFactory).toHaveBeenCalledWith("@cf/baai/bge-m3");
      expect(mockEmbed).toHaveBeenCalledWith({
        model: mockEmbeddingModel,
        value: "test puzzle",
      });
    });

    it("should reject an empty provider response", async () => {
      mockEmbed.mockResolvedValue({ embedding: [] });

      await expect(generateEmbedding("test")).rejects.toThrow(
        "Invalid embedding response - empty embedding array"
      );
    });

    it("should preserve useful provider errors", async () => {
      mockEmbed.mockRejectedValue(new Error("Workers AI unavailable"));

      await expect(generateEmbedding("test")).rejects.toThrow(
        "Embedding generation failed: Workers AI unavailable"
      );
    });
  });

  describe("generateEmbeddingsBatch", () => {
    it("should return empty array for empty input", async () => {
      await expect(generateEmbeddingsBatch([])).resolves.toEqual([]);
    });

    it("should generate embeddings for multiple texts", async () => {
      mockEmbed
        .mockResolvedValueOnce({ embedding: [0.1, 0.2] })
        .mockResolvedValueOnce({ embedding: [0.3, 0.4] });

      await expect(generateEmbeddingsBatch(["first", "second"])).resolves.toEqual([
        [0.1, 0.2],
        [0.3, 0.4],
      ]);
      expect(mockEmbed).toHaveBeenCalledTimes(2);
    });
  });

  describe("generatePuzzleEmbedding", () => {
    it("should combine puzzle fields into one semantic value", async () => {
      mockEmbed.mockResolvedValue({ embedding: [0.5, 0.6] });

      await generatePuzzleEmbedding({
        puzzle: "CAT over WALK",
        answer: "catwalk",
        category: "phrases",
        puzzleType: "rebus",
      });

      expect(mockEmbed).toHaveBeenCalledWith(
        expect.objectContaining({
          value: expect.stringContaining("Puzzle: CAT over WALK"),
        })
      );
      expect(mockEmbed.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({
          value: expect.stringContaining("Category: phrases"),
        })
      );
    });
  });

  describe("isEmbeddingAvailable", () => {
    it("should return true for the Workers AI provider", () => {
      expect(isEmbeddingAvailable()).toBe(true);
    });

    it("should return false for a non-Workers-AI provider", () => {
      mockGetAIProvider.mockReturnValue({
        getName: jest.fn(() => "disabled"),
      });

      expect(isEmbeddingAvailable()).toBe(false);
    });

    it("should return false when provider discovery fails", () => {
      mockGetAIProvider.mockImplementationOnce(() => {
        throw new Error("No provider");
      });

      expect(isEmbeddingAvailable()).toBe(false);
    });
  });
});
