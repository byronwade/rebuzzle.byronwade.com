import { AI_CONFIG, resolveWorkersAiModelId, validateApiKeys } from "../config";
import { BLIND_SOLVE_REQUIRED_VOTES } from "../puzzle-agent/quality-contract";

describe("Workers AI config", () => {
  it("keeps native @cf/ model ids", () => {
    expect(resolveWorkersAiModelId("@cf/meta/llama-3.1-8b-instruct-fast")).toBe(
      "@cf/meta/llama-3.1-8b-instruct-fast"
    );
  });

  it("uses enough distinct vision models to satisfy the blind-solve quorum", () => {
    const models = AI_CONFIG.visualRecognition.models;
    expect(models.length).toBeGreaterThanOrEqual(BLIND_SOLVE_REQUIRED_VOTES);
    expect(models).toEqual(
      expect.arrayContaining([
        "@cf/meta/llama-3.2-11b-vision-instruct",
        "@cf/meta/llama-4-scout-17b-16e-instruct",
      ])
    );
    expect(models).not.toEqual(expect.arrayContaining(["@cf/zai-org/glm-4.7-flash"]));
    expect(models).not.toEqual(expect.arrayContaining(["@cf/meta/llama-3.1-8b-instruct-fast"]));
  });

  it("maps leftover Vercel AI Gateway ids onto Workers AI models", () => {
    expect(resolveWorkersAiModelId("openai/gpt-5.6-luna")).toBe("@cf/openai/gpt-oss-120b");
    expect(resolveWorkersAiModelId("google/gemini-3-flash")).toBe("@cf/zai-org/glm-4.7-flash");
    expect(resolveWorkersAiModelId("google/gemini-embedding-001")).toBe("@cf/baai/bge-m3");
  });

  it("does not require Vercel or vendor API keys", () => {
    expect(validateApiKeys()).toEqual({ valid: true, missing: [], provider: "workers-ai" });
  });
});
