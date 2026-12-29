import {
  changeReminderHour,
  readReminder,
  sendTestReminder,
  turnOffReminder,
  turnOnReminder,
} from "../browser-client";

const KEY = `B${"A".repeat(86)}`;
const OLD_KEY = `B${"Q".repeat(86)}`;
const bytes = (key: string) => Uint8Array.from(Buffer.from(key, "base64url")).buffer;

function subscription(key = KEY, endpoint = "https://fcm.googleapis.com/fcm/send/one") {
  return {
    endpoint,
    options: { applicationServerKey: bytes(key) },
    toJSON: () => ({ endpoint, keys: { auth: "auth", p256dh: "p256dh" } }),
    unsubscribe: jest.fn(async () => true),
  };
}

type Saved = ReturnType<typeof subscription>;
let current: Saved | null;
let registered: boolean;
const order: string[] = [];
const requestPermission = jest.fn();
const register = jest.fn();
const subscribe = jest.fn();
const fetchMock = jest.fn();
const original = {
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  window: Object.getOwnPropertyDescriptor(globalThis, "window"),
  notification: Object.getOwnPropertyDescriptor(globalThis, "Notification"),
  fetch: globalThis.fetch,
};
const define = (name: string, value: unknown) =>
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const ON = { enabled: true, hour: 13, timeZone: "America/New_York", subscriptionId: "sub-1" };

/** Answers by the last path segment, so tests only list what matters to them. */
function server(replies: Record<string, Response | (() => Response)>) {
  fetchMock.mockImplementation(async (url: string) => {
    const action = url.split("/").pop()!;
    order.push(action);
    const found = replies[action] ?? reply({ vapidPublicKey: KEY });
    return typeof found === "function" ? found() : found.clone();
  });
}
const sent = (action: string) =>
  fetchMock.mock.calls
    .filter(([url]) => url.endsWith(`/${action}`))
    .map(([, init]) => JSON.parse(init.body));

function browser({
  permission = "default",
  userAgent = "Chrome",
  push = true,
  standalone = false,
} = {}) {
  const pushManager = {
    getSubscription: async () => current,
    subscribe,
  };
  const registration = { pushManager };
  define("navigator", {
    userAgent,
    platform: "Win32",
    maxTouchPoints: 0,
    ...(push
      ? {
          serviceWorker: {
            getRegistration: async () => (registered ? registration : undefined),
            register,
            ready: Promise.resolve(registration),
          },
        }
      : {}),
  });
  const notification = { permission, requestPermission };
  define("window", {
    matchMedia: () => ({ matches: standalone }),
    ...(push ? { PushManager: class {}, Notification: notification } : {}),
  });
  define("Notification", notification);
}

beforeEach(() => {
  jest.clearAllMocks();
  order.length = 0;
  current = null;
  registered = false;
  requestPermission.mockImplementation(async () => {
    order.push("permission");
    return "granted";
  });
  register.mockImplementation(async () => {
    order.push("register");
    registered = true;
  });
  subscribe.mockImplementation(async () => {
    order.push("browser-subscribe");
    current = subscription();
    return current;
  });
  define("fetch", fetchMock);
  browser();
  server({});
});

afterAll(() => {
  for (const [name, descriptor] of [
    ["navigator", original.navigator],
    ["window", original.window],
    ["Notification", original.notification],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  globalThis.fetch = original.fetch;
});

describe("reading the reminder", () => {
  it("never prompts, registers a worker or subscribes", async () => {
    expect(await readReminder()).toEqual({ key: KEY, state: { status: "off" } });
    expect(requestPermission).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(order).toEqual(["vapid-public-key"]);
  });

  it("offers nothing until the server can deliver", async () => {
    server({ "vapid-public-key": reply({ error: "no keys" }, 503) });
    expect((await readReminder()).state).toEqual({ status: "unavailable" });
  });

  it("explains what this browser needs", async () => {
    browser({ push: false });
    expect((await readReminder()).state).toEqual({ status: "unsupported" });
    browser({ push: false, userAgent: "iPhone Safari" });
    expect((await readReminder()).state).toEqual({ status: "install" });
    browser({ push: false, userAgent: "iPhone Safari", standalone: true });
    expect((await readReminder()).state).toEqual({ status: "unsupported" });
    browser({ permission: "denied" });
    expect((await readReminder()).state).toEqual({ status: "blocked" });
  });

  it("trusts the server, not the browser, about being on", async () => {
    registered = true;
    current = subscription();
    server({ verify: reply({ enabled: false }) });
    expect((await readReminder()).state).toEqual({ status: "off" });
    server({ verify: reply(ON) });
    expect((await readReminder()).state).toMatchObject({ status: "on", hour: 13 });
    current = subscription(OLD_KEY);
    expect((await readReminder()).state).toEqual({ status: "off" });
  });
});

describe("turning the reminder on", () => {
  it("asks for permission before anything else and saves the chosen hour", async () => {
    server({ subscribe: reply(ON) });
    expect(await turnOnReminder(KEY, 13)).toMatchObject({ status: "on", subscriptionId: "sub-1" });
    expect(order).toEqual(["permission", "register", "browser-subscribe", "subscribe"]);
    expect(subscribe.mock.calls[0][0].userVisibleOnly).toBe(true);
    expect(sent("subscribe")[0]).toMatchObject({ dailyOptIn: true, hour: 13 });
    expect(sent("subscribe")[0].timeZone).toEqual(expect.any(String));
  });

  it("stops at a refusal without registering anything", async () => {
    requestPermission.mockResolvedValueOnce("denied");
    expect(await turnOnReminder(KEY, 9)).toEqual({ status: "blocked" });
    requestPermission.mockResolvedValueOnce("default");
    expect(await turnOnReminder(KEY, 9)).toEqual({ status: "off" });
    expect(register).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("replaces a subscription made with an older server key", async () => {
    const old = subscription(OLD_KEY);
    current = old;
    server({ subscribe: reply(ON) });
    await turnOnReminder(KEY, 9);
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);
  });

  it("takes a fresh address when another account used this browser", async () => {
    const theirs = subscription();
    current = theirs;
    const replies = [reply({ error: "owned" }, 409), reply(ON)];
    server({ subscribe: () => replies.shift()! });
    expect(await turnOnReminder(KEY, 13)).toMatchObject({ status: "on" });
    expect(theirs.unsubscribe).toHaveBeenCalled();
    expect(sent("subscribe")).toHaveLength(2);
  });

  it("leaves nothing half on when the server cannot save it", async () => {
    server({ subscribe: reply({ error: "Browser reminders are temporarily unavailable." }, 503) });
    await expect(turnOnReminder(KEY, 9)).rejects.toThrow("temporarily unavailable");
    expect(current?.unsubscribe).toHaveBeenCalled();
  });
});

describe("an active reminder", () => {
  beforeEach(() => {
    registered = true;
    current = subscription();
  });

  it("changes the hour without a new prompt and survives a failed change", async () => {
    server({ subscribe: reply({ ...ON, hour: 19 }) });
    expect(await changeReminderHour(19)).toMatchObject({ hour: 19 });
    server({ subscribe: reply({ error: "Please wait before trying again." }, 429) });
    await expect(changeReminderHour(9)).rejects.toThrow("Please wait");
    expect(current?.unsubscribe).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("turns off in the browser even if the server cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await turnOffReminder()).toEqual({ status: "off" });
    expect(current?.unsubscribe).toHaveBeenCalled();
  });

  it("reports a test that did not go out", async () => {
    server({ test: reply({}, 200) });
    await expect(sendTestReminder("sub-1")).resolves.toBeUndefined();
    server({ test: reply({ error: "Please enable this browser again." }, 410) });
    await expect(sendTestReminder("sub-1")).rejects.toThrow("enable this browser again");
  });
});
