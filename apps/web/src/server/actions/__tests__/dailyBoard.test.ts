const verify = jest.fn();
const revoked = jest.fn();
const stableZone = jest.fn();
const getPuzzle = jest.fn();
const getAttempt = jest.fn();
const checkAdmin = jest.fn();
jest.mock("@/db", () => ({
  db: {
    puzzleAttemptOps: {
      hasTodayAttempt: (...args: unknown[]) => getAttempt(...args),
    },
  },
}));
jest.mock("@/lib/admin-auth", () => ({ isAdmin: (...args: unknown[]) => checkAdmin(...args) }));
jest.mock("@/lib/auth/session-revocation", () => ({
  isSessionRevoked: (...args: unknown[]) => revoked(...args),
}));
jest.mock("@/lib/journey-timezone", () => ({
  resolveStableJourneyTimeZone: (...args: unknown[]) => stableZone(...args),
}));
jest.mock("@/lib/jwt", () => ({ verifyToken: (...args: unknown[]) => verify(...args) }));
jest.mock("@/lib/timezone", () => ({ resolveRequestTimeZone: async () => "UTC" }));
jest.mock("@/server/request", () => ({
  cookies: async () => ({ get: () => ({ value: "fixture" }) }),
}));
jest.mock("../puzzleGenerationActions", () => ({
  getTodaysPuzzle: (...args: unknown[]) => getPuzzle(...args),
}));

import { fetchGameOverSolution, loadDailyBoard } from "../gameActions";

describe("daily board request", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    verify.mockResolvedValue({ userId: "guest", iat: 42 });
    revoked.mockResolvedValue(false);
    stableZone.mockResolvedValue("America/New_York");
    getAttempt.mockResolvedValue({ hasAttempt: false, wasSuccessful: false });
    getPuzzle.mockResolvedValue({
      success: true,
      puzzle: {
        id: "fixture",
        puzzle: "a clue",
        difficulty: 7,
        answer: "do not expose",
        keyword: "do not expose",
        explanation: "do not expose",
        hints: ["Look closely"],
      },
    });
    checkAdmin.mockResolvedValue(false);
  });
  it("uses one verified identity and calendar day for both reads without leaking the solution", async () => {
    const result = await loadDailyBoard(false);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(revoked).toHaveBeenCalledTimes(1);
    expect(stableZone).toHaveBeenCalledTimes(1);
    expect(getAttempt).toHaveBeenCalledWith("guest", getPuzzle.mock.calls[0][1]);
    expect(result.puzzleDay).toBe(getPuzzle.mock.calls[0][1]);
    expect(getPuzzle.mock.calls[0][2]).toEqual({ allowAiGenerate: false });
    expect(checkAdmin).not.toHaveBeenCalled();
    expect(result.gameData.id).toBe("fixture");
    expect(JSON.stringify(result)).not.toContain("do not expose");
  });
  it("does not let uncertainty reopen a locked day", async () => {
    getAttempt.mockRejectedValueOnce(new Error("fixture failure"));
    await expect(loadDailyBoard(false)).rejects.toThrow("fixture failure");
  });
  it("fails when the puzzle can't be read, instead of claiming there is none", async () => {
    getPuzzle.mockResolvedValueOnce({ success: false, error: "Unable to load today's puzzle" });
    await expect(loadDailyBoard(false)).rejects.toThrow(/could not be read/);
  });
  it("tells the answer only to a player who has finished", async () => {
    expect(await fetchGameOverSolution()).toMatchObject({ locked: false, answer: "" });
    getAttempt.mockResolvedValueOnce({ hasAttempt: true, wasSuccessful: true });
    expect(await fetchGameOverSolution()).toMatchObject({ locked: true, answer: "do not expose" });
  });
  it("does not send a player back to solve a puzzle because the results can't be read", async () => {
    getAttempt.mockRejectedValueOnce(new Error("fixture failure"));
    await expect(fetchGameOverSolution()).rejects.toThrow("fixture failure");
  });
  it("never reuses another request's identity or permits a revoked preview", async () => {
    checkAdmin.mockResolvedValueOnce(true);
    expect((await loadDailyBoard(true)).previewAllowed).toBe(true);
    revoked.mockResolvedValueOnce(true);
    expect((await loadDailyBoard(true)).previewAllowed).toBe(false);
    expect(verify).toHaveBeenCalledTimes(2);
    expect(checkAdmin).toHaveBeenCalledTimes(1);
    expect(getAttempt).toHaveBeenCalledTimes(1);
  });
});
