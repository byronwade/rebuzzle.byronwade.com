const mockGetAuthenticatedUser = jest.fn();
const mockResolvePlusStatus = jest.fn();
const mockGetCachedLeaderboardData = jest.fn();
const mockFindStatsByUserId = jest.fn();
const mockGetUserRank = jest.fn();
const mockListRecentCommunityPuzzles = jest.fn();
const mockFindSubmissionBySlug = jest.fn();

jest.mock("@/lib/auth-middleware", () => ({
  getAuthenticatedUser: (...args: unknown[]) => mockGetAuthenticatedUser(...args),
}));
jest.mock("@/lib/storekit/plus-entitlement", () => ({
  resolvePlusStatus: (...args: unknown[]) => mockResolvePlusStatus(...args),
}));
jest.mock("@/lib/cache/leaderboard", () => ({
  getCachedLeaderboardData: (...args: unknown[]) => mockGetCachedLeaderboardData(...args),
}));
jest.mock("@/db/operations", () => ({
  timeframeStart: jest.fn(() => null),
}));
jest.mock("@/db", () => ({
  db: {
    userStatsOps: {
      findByUserId: (...args: unknown[]) => mockFindStatsByUserId(...args),
      getUserRank: (...args: unknown[]) => mockGetUserRank(...args),
    },
  },
}));
jest.mock("@/lib/ugc/submissions", () => ({
  listRecentCommunityPuzzles: (...args: unknown[]) => mockListRecentCommunityPuzzles(...args),
  findSubmissionBySlug: (...args: unknown[]) => mockFindSubmissionBySlug(...args),
}));

import { GET as getCommunityPuzzle } from "../community/puzzles/[slug]/route";
import { GET as getCommunityList } from "../community/route";
import { GET as getLeaderboard } from "../leaderboard/route";
import { GET as getPlus, POST as postPlus } from "../user/plus/route";

describe("Cross-platform parity APIs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("reports and syncs account-linked Plus status on /api/user/plus", async () => {
    mockGetAuthenticatedUser.mockResolvedValueOnce(null);
    const unauth = await getPlus(new Request("https://rebuzzle.test/api/user/plus"));
    expect(unauth.status).toBe(401);

    mockGetAuthenticatedUser.mockResolvedValueOnce({
      userId: "member-1",
      username: "alice",
      isGuestToken: false,
    });
    mockResolvePlusStatus.mockResolvedValueOnce({ hasPlus: true, linkedAccount: true });
    const synced = await postPlus(
      new Request("https://rebuzzle.test/api/user/plus", { method: "POST" })
    );
    expect(synced.status).toBe(200);
    expect(synced.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(synced.json()).resolves.toEqual({
      success: true,
      hasPlus: true,
      linkedAccount: true,
      isGuest: false,
    });
  });

  it("returns BoardPlayer list, OwnStanding, and private cache headers on /api/leaderboard", async () => {
    mockGetCachedLeaderboardData.mockResolvedValue([
      {
        user: { id: "u-1", username: "ada" },
        stats: { level: 18, points: 4200, streak: 27 },
      },
      {
        user: { id: "u-2", username: "grace" },
        stats: { level: 11, points: 3100, streak: 12 },
      },
    ]);

    const anonRes = await getLeaderboard(
      new Request("https://rebuzzle.test/api/leaderboard?list=streak")
    );
    expect(anonRes.status).toBe(200);
    expect(anonRes.headers.get("Cache-Control")).toContain("public");
    const anonBody = await anonRes.json();
    expect(anonBody).toMatchObject({
      success: true,
      board: "streak",
      sortBy: "streak",
      you: null,
      players: [
        { id: "u-1", name: "ada", level: 18, points: 4200, streak: 27 },
        { id: "u-2", name: "grace", level: 11, points: 3100, streak: 12 },
      ],
    });

    mockGetAuthenticatedUser.mockResolvedValueOnce({
      userId: "u-3",
      username: "linus",
      isGuestToken: false,
    });
    mockFindStatsByUserId.mockResolvedValueOnce({
      level: 7,
      points: 1850,
      streak: 4,
      lastPlayDate: new Date().toISOString(),
    });
    mockGetUserRank.mockResolvedValueOnce(9);

    const authRes = await getLeaderboard(
      new Request("https://rebuzzle.test/api/leaderboard?list=week", {
        headers: { Authorization: "Bearer test-token" },
      })
    );
    expect(authRes.status).toBe(200);
    expect(authRes.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(authRes.json()).resolves.toMatchObject({
      success: true,
      board: "week",
      you: { id: "u-3", name: "linus", level: 7, points: 1850, rank: 9 },
    });
  });

  it("serves answer-blind community gallery and puzzle endpoints", async () => {
    mockListRecentCommunityPuzzles.mockResolvedValueOnce([
      {
        id: "sub-1",
        slug: "split-second",
        title: "Split Timing",
        username: "ada",
        status: "featured",
        rebusPuzzle: "SE / COND",
        visual: { layout: "stack", layers: [] },
        techniqueId: "position",
        difficulty: 6,
        answer: "split second",
        moderationNotes: "private",
      },
    ]);

    const listRes = await getCommunityList(new Request("https://rebuzzle.test/api/community"));
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.puzzles).toHaveLength(1);
    expect(listJson.puzzles[0].answer).toBeUndefined();
    expect(listJson.puzzles[0].moderationNotes).toBeUndefined();

    mockFindSubmissionBySlug.mockResolvedValueOnce({
      id: "sub-1",
      slug: "split-second",
      title: "Split Timing",
      username: "ada",
      status: "approved",
      puzzleId: "puz-99",
      rebusPuzzle: "SE / COND",
      visual: { layout: "stack", layers: [] },
      hints: ["Look at the break"],
      techniqueId: "position",
      difficulty: 6,
      answer: "split second",
      eveReview: { internal: true },
    });

    const detailRes = await getCommunityPuzzle(
      new Request("https://rebuzzle.test/api/community/puzzles/split-second"),
      { params: Promise.resolve({ slug: "split-second" }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.submission).toMatchObject({
      slug: "split-second",
      puzzleId: "puz-99",
      hints: ["Look at the break"],
    });
    expect(detailJson.submission.answer).toBeUndefined();
    expect(detailJson.submission.eveReview).toBeUndefined();
  });

  it("strips private authoring concepts/roles via toPublicVisual and sets Vary + private no-store on auth headers", async () => {
    mockListRecentCommunityPuzzles.mockResolvedValueOnce([
      {
        id: "sub-2",
        slug: "secret-clue",
        title: "Hidden",
        username: "ada",
        status: "featured",
        rebusPuzzle: "A + B",
        visual: {
          mode: "composed",
          layout: "row",
          caption: "Private authoring caption",
          layers: [
            {
              kind: "pictogram",
              concept: "lighthouse",
              role: "compound-root",
              emojiFallback: "💡",
              svg: "<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='6'/></svg>",
            },
          ],
        },
        techniqueId: "compound",
        difficulty: 5,
      },
    ]);

    const commRes = await getCommunityList(new Request("https://rebuzzle.test/api/community"));
    const commJson = await commRes.json();
    expect(commJson.puzzles[0].visual.caption).toBeUndefined();
    expect(commJson.puzzles[0].visual.layers[0].concept).toBeUndefined();
    expect(commJson.puzzles[0].visual.layers[0].role).toBeUndefined();

    // Expired/invalid Authorization header must still emit private, no-store + Vary
    mockGetAuthenticatedUser.mockResolvedValueOnce(null);
    mockGetCachedLeaderboardData.mockResolvedValueOnce([]);
    const lbRes = await getLeaderboard(
      new Request("https://rebuzzle.test/api/leaderboard?list=today", {
        headers: { Authorization: "Bearer expired-jwt" },
      })
    );
    expect(lbRes.headers.get("Cache-Control")).toBe("private, no-store");
    expect(lbRes.headers.get("Vary")).toBe("Authorization, Cookie");

    // Canonical Web Cookie: rebuzzle_auth= must resolve viewer and emit private, no-store
    mockGetAuthenticatedUser.mockResolvedValueOnce({
      userId: "u-web",
      username: "web_player",
      email: "web@example.com",
      isGuestToken: false,
    });
    mockGetCachedLeaderboardData.mockResolvedValueOnce([
      {
        user: { id: "u-web", username: "web_player" },
        stats: { level: 7, points: 640, streak: 4 },
      },
    ]);
    const cookieLbRes = await getLeaderboard(
      new Request("https://rebuzzle.test/api/leaderboard?list=allTime", {
        headers: { Cookie: "rebuzzle_auth=test-jwt; rebuzzle-tz=UTC" },
      })
    );
    expect(cookieLbRes.headers.get("Cache-Control")).toBe("private, no-store");
    const cookieLbJson = await cookieLbRes.json();
    expect(cookieLbJson.you).toEqual({
      id: "u-web",
      name: "web_player",
      level: 7,
      points: 640,
      streak: 4,
      rank: 1,
    });
  });
});
