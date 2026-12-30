import { GET } from "../route";

jest.mock("@/lib/auth-middleware", () => ({
  getAuthenticatedUser: async () => ({ userId: "creator" }),
}));
// The approval store is covered in original-artwork-catalog.test.ts. This route
// test must not open a MongoDB connection for every candidate in the library.
jest.mock("@/lib/ugc/original-artwork-catalog", () => ({
  listApprovedOriginalArtwork: async () => [{ id: "approved-example", concept: "example" }],
}));
jest.mock("@/lib/ugc/require-studio-user", () => ({
  requireStudioUser: async () => ({ ok: true }),
}));
jest.mock("@/lib/ugc/studio-ai-quota", () => ({
  getStudioAiQuota: async () => ({ used: 0, limit: 3, remaining: 3 }),
}));
it("exposes discovery separately from supported puzzle readings", async () => {
  const response = await GET(new Request("https://rebuzzle.test/api/studio/catalog"));
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.pictograms).toContainEqual({ id: "approved-example", concept: "example" });
  const citrus = body.pictograms.find((item: { concept: string }) => item.concept === "citrus");
  expect(citrus.searchAliases).toContain("lemon");
  expect(citrus.approvedReadings).toEqual(["citrus"]);
  expect(citrus.commonConfusions).toEqual(["orange", "lemon"]);
});
