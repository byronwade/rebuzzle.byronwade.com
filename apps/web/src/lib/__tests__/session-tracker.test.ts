import { trackEvent, trackUserSession } from "../analytics";
import {
  endSession,
  getSessionId,
  isReturningUser,
  setupSessionTracking,
} from "../session-tracker";

const originals = ["window", "document", "localStorage", "fetch"].map(
  (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
);

afterEach(() => {
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});

function browser() {
  const values = new Map<string, string>();
  const storage = {
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: jest.fn((key: string) => values.delete(key)),
  };
  const tab = Object.assign(new EventTarget(), { localStorage: storage });
  const send = jest.fn(async (_url: string, _options: RequestInit) => new Response());
  for (const [key, value] of Object.entries({
    window: tab,
    document: new EventTarget(),
    localStorage: storage,
    fetch: send,
  })) {
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  return { tab, storage, send };
}

it.each(["blocked", "full"])("skips optional tracking if storage is %s", (mode) => {
  const { tab, storage, send } = browser();
  const reject = () => {
    throw new Error(mode);
  };
  if (mode === "blocked") Object.defineProperty(tab, "localStorage", { get: reject });
  else storage.setItem.mockImplementation(reject);

  expect(setupSessionTracking()).toBeUndefined();
  expect(isReturningUser()).toBe(false);
  expect(trackUserSession()).toBeUndefined();
  trackEvent("game_start");
  endSession();
  expect(send).not.toHaveBeenCalled();
});

it("keeps a suspended board active and closes only once when it leaves", () => {
  const { tab, send } = browser();
  const first = setupSessionTracking();
  expect(first?.sessionId).toBeTruthy();
  expect(setupSessionTracking("player")?.sessionId).toBe(first?.sessionId);
  tab.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
  expect(send).not.toHaveBeenCalled();
  tab.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: false }));
  expect(send).toHaveBeenCalledTimes(1);
  const [path, options] = send.mock.calls[0];
  expect(path).toBe("/api/analytics/events");
  expect(options.keepalive).toBe(true);
  expect(JSON.parse(String(options.body))).toMatchObject({
    eventType: "SESSION_END",
    sessionId: first?.sessionId,
  });
});

it("losing storage after sign-in never prevents the next interaction", () => {
  const { storage, send } = browser();
  expect(getSessionId()).toBeTruthy();
  const fail = () => {
    throw new Error("denied");
  };
  storage.getItem.mockImplementation(fail);
  expect(setupSessionTracking("player")).toBeUndefined();
  trackEvent("guess_submitted");
  endSession();
  expect(send).not.toHaveBeenCalled();
});
