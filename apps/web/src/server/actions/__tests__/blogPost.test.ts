const find = jest.fn();
jest.mock("@/db", () => ({ db: {} }));
jest.mock("@/db/mongodb", () => ({
  getCollection: () => ({ aggregate: () => ({ toArray: () => find() }) }),
}));
jest.mock("@/lib/admin-auth", () => ({ isAdmin: jest.fn() }));
jest.mock("@/lib/blog/repository-posts", () => ({
  loadRepositoryBlogPosts: () => [{ slug: "in-the-repository", title: "Kept in the code" }],
}));
jest.mock("@/lib/jwt", () => ({ verifyToken: jest.fn() }));
jest.mock("@/server/request", () => ({ cookies: jest.fn() }));

import { fetchBlogPost } from "../blogActions";

describe("looking up a blog post", () => {
  beforeEach(() => jest.clearAllMocks());

  it("says when there is no such post", async () => {
    find.mockResolvedValue([]);
    expect(await fetchBlogPost("never-written")).toBeNull();
  });

  // A page answers "not found" to null, and search engines then drop it.
  it("never calls a post missing because the database is down", async () => {
    find.mockRejectedValue(new Error("fixture failure"));
    await expect(fetchBlogPost("a-real-post")).rejects.toThrow("fixture failure");
  });

  it("needs no database for a post kept in the repository", async () => {
    expect(await fetchBlogPost("in-the-repository")).toMatchObject({ title: "Kept in the code" });
    expect(find).not.toHaveBeenCalled();
  });
});
