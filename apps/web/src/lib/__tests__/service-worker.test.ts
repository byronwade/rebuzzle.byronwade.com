import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

function worker(policy = "private, no-store") {
  const listeners = new Map<string, (event: any) => void>();
  const put = jest.fn();
  const open = jest.fn(async () => ({ put }));
  const match = jest.fn(async () => undefined);
  const fetch = jest.fn(
    async () => new Response("response", { headers: { "Cache-Control": policy } })
  );
  runInNewContext(readFileSync(join(process.cwd(), "public/sw.js"), "utf8"), {
    self: {
      addEventListener: (name: string, callback: (event: any) => void) =>
        listeners.set(name, callback),
    },
    caches: { open, match },
    fetch,
    URL,
    Request,
    Response,
    location: { origin: "https://example.com" },
    console: { log: () => {}, warn: () => {}, error: () => {} },
  });
  return { listeners, open, match, put, fetch };
}

it("never caches a TanStack server-function response", async () => {
  const context = worker();
  let response: Promise<Response> | undefined;
  context.listeners.get("fetch")!({
    request: new Request("https://example.com/_serverFn/session"),
    respondWith: (value: Promise<Response>) => {
      response = value;
    },
  });
  expect((await response)?.status).toBe(200);
  expect(context.match).not.toHaveBeenCalled();
  expect(context.open).not.toHaveBeenCalled();
});

it("honors private document responses", async () => {
  const context = worker();
  let response: Promise<Response> | undefined;
  context.listeners.get("fetch")!({
    request: new Request("https://example.com/profile"),
    respondWith: (value: Promise<Response>) => {
      response = value;
    },
  });
  expect((await response)?.status).toBe(200);
  expect(context.open).not.toHaveBeenCalled();
});
