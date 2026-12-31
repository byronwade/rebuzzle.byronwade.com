import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const source = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");

function worker(windows: Array<{ url: string; focus: jest.Mock }> = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const showNotification = jest.fn(async () => {});
  const openWindow = jest.fn(async () => null);
  const claim = jest.fn(async () => {});
  const skipWaiting = jest.fn();
  const caches = {
    keys: jest.fn(async () => ["rebuzzle-cache-v3.0.0", "rebuzzle-runtime-v3.0.0", "other-app"]),
    delete: jest.fn(async () => true),
  };
  runInNewContext(source, {
    self: {
      addEventListener: (name: string, callback: (event: unknown) => void) =>
        listeners.set(name, callback),
      registration: { showNotification },
      clients: { matchAll: async () => windows, openWindow, claim },
      skipWaiting,
    },
    caches,
    URL,
  });
  const fire = async (name: string, event: object = {}) => {
    let work: Promise<unknown> = Promise.resolve();
    listeners.get(name)!({
      ...event,
      waitUntil: (value: Promise<unknown>) => {
        work = value;
      },
    });
    await work;
  };
  return { listeners, fire, showNotification, openWindow, claim, skipWaiting, caches };
}

it("never handles page requests, so it cannot serve an old puzzle", () => {
  expect([...worker().listeners.keys()].sort()).toEqual([
    "activate",
    "install",
    "notificationclick",
    "push",
  ]);
});

it("clears its own old page copies and leaves other storage alone", async () => {
  const context = worker();
  await context.fire("install");
  await context.fire("activate");
  expect(context.skipWaiting).toHaveBeenCalled();
  expect(context.caches.delete.mock.calls).toEqual([
    ["rebuzzle-cache-v3.0.0"],
    ["rebuzzle-runtime-v3.0.0"],
  ]);
  expect(context.claim).toHaveBeenCalled();
});

it("shows one spoiler-free reminder, whatever the message contains", async () => {
  const context = worker();
  const malformed = () => {
    throw new SyntaxError("not JSON");
  };
  await context.fire("push", { data: { json: () => ({ kind: "daily", title: "HANGMAN" }) } });
  await context.fire("push", { data: { json: malformed } });
  await context.fire("push", { data: null });
  const [first, ...rest] = context.showNotification.mock.calls as unknown[][];
  expect(first).toEqual([
    "Today’s rebus is ready",
    expect.objectContaining({ tag: "rebuzzle-daily" }),
  ]);
  expect(JSON.stringify(first)).not.toContain("HANGMAN");
  for (const call of rest) expect(call).toEqual(first);

  // A slower one says why, and still replaces whatever is already showing.
  for (const [kind, words] of [
    ["weekly", "once a week"],
    ["last", "the last reminder"],
  ]) {
    await context.fire("push", { data: { json: () => ({ kind }) } });
    expect(context.showNotification).toHaveBeenLastCalledWith(
      "Today’s rebus is ready",
      expect.objectContaining({ tag: "rebuzzle-daily", body: expect.stringContaining(words!) })
    );
  }
  await context.fire("push", { data: { json: () => ({ kind: "toString" }) } });
  expect(context.showNotification.mock.calls.at(-1)).toEqual(first);

  await context.fire("push", { data: { json: () => ({ kind: "test" }) } });
  expect(context.showNotification).toHaveBeenLastCalledWith(
    "Reminders are on",
    expect.objectContaining({ tag: "rebuzzle-test" })
  );
});

it("returns to an open game, or opens one without disturbing other pages", async () => {
  const notification = { close: jest.fn() };
  const game = { url: "https://example.com/", focus: jest.fn(async () => {}) };
  const settings = { url: "https://example.com/settings", focus: jest.fn(async () => {}) };

  const open = worker([settings, game]);
  await open.fire("notificationclick", { notification });
  expect(notification.close).toHaveBeenCalled();
  expect(game.focus).toHaveBeenCalled();
  expect(open.openWindow).not.toHaveBeenCalled();

  const elsewhere = worker([settings]);
  await elsewhere.fire("notificationclick", { notification });
  expect(settings.focus).not.toHaveBeenCalled();
  expect(elsewhere.openWindow).toHaveBeenCalledWith("/");
});
