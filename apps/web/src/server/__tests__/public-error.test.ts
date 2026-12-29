import { isNotFound, isRedirect, notFound, redirect } from "@tanstack/react-router";
import { publicError } from "@/server/public-error";

describe("what the browser learns about a failed page", () => {
  let log: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => log.mockRestore());

  it("keeps the reason in the server's log", () => {
    const reason = new Error("getaddrinfo ENOTFOUND shard-00.cluster.example.net");
    const shown = publicError(reason) as Error;
    expect(shown.message).toBe("This page’s data didn’t load.");
    expect(shown.cause).toBeUndefined();
    expect(log).toHaveBeenCalledWith("[page data]", reason);
  });

  it("leaves missing pages and redirects alone", () => {
    expect(isNotFound(publicError(notFound()))).toBe(true);
    expect(isRedirect(publicError(redirect({ href: "/login" })))).toBe(true);
    expect(log).not.toHaveBeenCalled();
  });
});
