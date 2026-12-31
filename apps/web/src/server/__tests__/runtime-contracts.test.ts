import { type HttpRequest, HttpResponse } from "@/lib/http/response";
import { invokeHandler } from "../invoke-handler";
import { CRON_ROUTES, runScheduled } from "../scheduled";
import { applyResponsePolicy } from "../security";

describe("Worker HTTP contracts", () => {
  it("keeps independent auth cookies and request URL/params", async () => {
    const request = new Request("https://example.com/api/item/123?q=test", {
      headers: { cookie: "rebuzzle_auth=token" },
    });
    const response = await invokeHandler(
      async (incoming: HttpRequest, context: { params: Promise<{ id: string }> }) => {
        expect(incoming.requestUrl.searchParams.get("q")).toBe("test");
        expect(incoming.cookies.get("rebuzzle_auth")?.value).toBe("token");
        const result = HttpResponse.json(await context.params, { status: 201 });
        result.cookies.set("rebuzzle_auth", "value", {
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          path: "/",
        });
        result.cookies.delete("auth_token");
        return result;
      },
      request,
      { id: "123" }
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "123" });
    expect(response.headers.getSetCookie()).toEqual([
      "rebuzzle_auth=value; Path=/; HttpOnly; Secure; SameSite=lax",
      "auth_token=; Path=/; Max-Age=0",
    ]);
  });

  it("keeps private links out of referrers while enforcing the default on other routes", () => {
    const request = new Request("https://example.com/unsubscribe?token=example");
    for (const policy of ["no-referrer", "unsafe-url"]) {
      const response = applyResponsePolicy(
        request,
        new Response(null, { headers: { "Referrer-Policy": policy } })
      );
      expect(response.headers.get("Referrer-Policy")).toBe(
        policy === "no-referrer" ? "no-referrer" : "strict-origin-when-cross-origin"
      );
    }
  });

  it("caches public documents and keeps credentials and cookie writes private", () => {
    const publicResponse = applyResponsePolicy(
      new Request("https://example.com/blog"),
      new Response("blog")
    );
    expect(publicResponse.headers.get("Cache-Control")).toContain("s-maxage=60");
    expect(publicResponse.headers.get("Content-Security-Policy")).toContain("object-src 'none'");
    for (const headers of [
      { Cookie: "rebuzzle_auth=session" },
      { Authorization: "Bearer token" },
    ]) {
      const response = applyResponsePolicy(
        new Request("https://example.com/blog", { headers }),
        new Response("blog")
      );
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
    const write = HttpResponse.json({ ok: true });
    write.cookies.set("session", "new");
    expect(
      applyResponsePolicy(new Request("https://example.com/blog"), write).headers.get(
        "Cache-Control"
      )
    ).toBe("private, no-store");
    expect(
      applyResponsePolicy(
        new Request("https://example.com/blog/missing"),
        new Response("missing", { status: 404 })
      ).headers.get("Cache-Control")
    ).toBe("private, no-store");
  });
});

describe("Worker scheduled jobs", () => {
  it("preserves all six UTC jobs and fails closed without a secret", async () => {
    expect(Object.values(CRON_ROUTES).flat()).toHaveLength(7);
    const dispatch = jest.fn(async (_request: Request) => new Response("ok"));
    await expect(runScheduled("0 20 * * *", undefined, dispatch)).rejects.toThrow("CRON_SECRET");
    expect(dispatch).not.toHaveBeenCalled();
    await runScheduled("0 20 * * *", "fixture-secret", dispatch);
    expect(dispatch.mock.calls.map(([request]) => new URL(request.url).pathname)).toEqual([
      "/api/cron/generate-blog",
      "/api/cron/streak-reminder",
    ]);
    expect(dispatch.mock.calls[0]![0].headers.get("authorization")).toBe("Bearer fixture-secret");
    await expect(runScheduled("unknown", "fixture-secret", dispatch)).rejects.toThrow(
      "Unknown cron"
    );
  });
  it("dispatches browser reminders hourly, preserving the single daily UTC mail slot", async () => {
    const seen: string[] = [];
    const dispatch = async (request: Request) => {
      const url = new URL(request.url);
      seen.push(url.pathname + url.search);
      return new Response("ok");
    };
    for (let h = 0; h < 24; h++)
      await runScheduled(
        "0 * * * *",
        "fixture-secret",
        dispatch,
        undefined,
        Date.UTC(2026, 2, 8, h)
      );
    expect(seen.filter((x) => x === "/api/cron/send-notifications")).toHaveLength(1);
    expect(seen.filter((x) => x === "/api/cron/send-notifications?channel=browser")).toHaveLength(
      24
    );
    expect(seen.indexOf("/api/cron/send-notifications")).toBe(16);
  });
  it("reports failed jobs", async () => {
    await expect(
      runScheduled(
        "0 0 * * *",
        "fixture-secret",
        async () => new Response("unavailable", { status: 503 })
      )
    ).rejects.toThrow("503");
  });
});
