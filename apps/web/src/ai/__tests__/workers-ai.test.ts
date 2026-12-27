jest.mock("../binding", () => ({
  isWorkersAiAvailable: jest.fn(() => false),
  getWorkersAiBinding: jest.fn(() => undefined),
}));

import { isWorkersAiAvailable } from "../binding";
import {
  assertWorkersAIConfigured,
  formatWorkersAIError,
  getWorkersAIDiagnostics,
  isWorkersAIError,
  probeWorkersAI,
} from "../workers-ai";

const mockIsAvailable = jest.mocked(isWorkersAiAvailable);

describe("Workers AI diagnostics", () => {
  afterEach(() => {
    mockIsAvailable.mockReturnValue(false);
  });

  it("reports missing binding as not configured", () => {
    mockIsAvailable.mockReturnValue(false);
    const diagnostics = getWorkersAIDiagnostics();
    expect(diagnostics.provider).toBe("workers-ai");
    expect(diagnostics.authPath).toBe("missing");
    expect(diagnostics.likelyConfigured).toBe(false);
    expect(formatWorkersAIError(diagnostics)).toMatch(/`AI` binding/);
    expect(probeWorkersAI().ok).toBe(false);
    expect(() => assertWorkersAIConfigured()).toThrow(/`AI` binding/);
  });

  it("reports a present binding as configured", () => {
    mockIsAvailable.mockReturnValue(true);
    const diagnostics = getWorkersAIDiagnostics();
    expect(diagnostics.authPath).toBe("binding");
    expect(diagnostics.likelyConfigured).toBe(true);
    expect(probeWorkersAI()).toEqual({ ok: true, diagnostics });
    expect(() => assertWorkersAIConfigured()).not.toThrow();
  });

  it("detects Workers AI binding errors", () => {
    expect(isWorkersAIError(new Error("Cloudflare Workers AI is not available"))).toBe(true);
    expect(isWorkersAIError(new Error("Quality below threshold"))).toBe(false);
  });
});
