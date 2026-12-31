import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./sign-in";

const KEY = Buffer.alloc(65, 4).toString("base64url");
const ENDPOINT = "https://push.example.com/this-browser";

interface Sent {
  action: string;
  body: Record<string, unknown>;
}

/** A browser that can take reminders, with a push service that never leaves the page. */
async function prepare(
  page: Page,
  { permission = "granted", refuse = false }: { permission?: string; refuse?: boolean } = {}
): Promise<Sent[]> {
  const sent: Sent[] = [];
  await signIn(page.context());
  await page.addInitScript(
    ({ permission, endpoint }) => {
      const state = { asked: 0, subscribed: false };
      Object.assign(window, { reminderTest: state });
      Object.defineProperty(Notification, "permission", {
        get: () => (state.asked > 0 || permission === "denied" ? permission : "default"),
      });
      Notification.requestPermission = async () => {
        state.asked += 1;
        return permission as NotificationPermission;
      };
      let saved: PushSubscription | null = null;
      PushManager.prototype.getSubscription = async () => saved;
      PushManager.prototype.subscribe = async (options) => {
        state.subscribed = true;
        const key = options?.applicationServerKey as Uint8Array<ArrayBuffer>;
        saved = {
          endpoint,
          options: { applicationServerKey: key.buffer, userVisibleOnly: true },
          toJSON: () => ({ endpoint, keys: { auth: "auth", p256dh: "p256dh" } }),
          unsubscribe: async () => {
            state.subscribed = false;
            saved = null;
            return true;
          },
        } as unknown as PushSubscription;
        return saved;
      };
    },
    { permission, endpoint: ENDPOINT }
  );
  await page.route("**/api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const action = pathname.replace("/api/notifications/", "");
    if (action === "vapid-public-key") return route.fulfill({ json: { vapidPublicKey: KEY } });
    if (route.request().method() !== "POST" || action === pathname) {
      return route.fulfill({ json: { success: true } });
    }
    const body = route.request().postDataJSON() as Sent["body"];
    sent.push({ action, body });
    if (action === "subscribe" && refuse) {
      return route.fulfill({ status: 503, json: { error: "Reminders are busy. Try again." } });
    }
    return route.fulfill({
      json: {
        success: true,
        enabled: true,
        hour: body.hour,
        timeZone: body.timeZone,
        subscriptionId: "device-1",
      },
    });
  });
  await page.goto("/settings#reminders");
  return sent;
}

const browserState = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { reminderTest: { asked: number; subscribed: boolean } }).reminderTest
  );

test.describe("Reminders on this device", () => {
  test("asks only after a tap, then can be moved, tested and turned off", async ({ page }) => {
    const sent = await prepare(page);
    const turnOn = page.getByRole("button", { name: "Turn on" });
    await expect(turnOn).toBeVisible();
    expect(await browserState(page)).toEqual({ asked: 0, subscribed: false });
    expect(sent).toEqual([]);

    const times = page.getByRole("radiogroup", { name: "Reminder time" }).getByRole("radio");
    const first = Number(await times.first().getAttribute("value"));
    const last = Number(await times.last().getAttribute("value"));
    await turnOn.click();
    await expect(page.getByText("On for this device")).toBeVisible();
    expect(sent.at(-1)).toMatchObject({
      action: "subscribe",
      body: { dailyOptIn: true, hour: first, subscription: { endpoint: ENDPOINT } },
    });

    await times.last().click();
    await expect
      .poll(() => sent.at(-1))
      .toMatchObject({ action: "subscribe", body: { hour: last } });
    await expect(times.last()).toBeChecked();

    await page.getByRole("button", { name: "Send a test" }).click();
    await expect(page.getByText("Test sent. It should appear in a moment.")).toBeVisible();
    expect(sent.at(-1)).toEqual({ action: "test", body: { subscriptionId: "device-1" } });

    await page.getByRole("button", { name: "Turn off" }).click();
    await expect(turnOn).toBeVisible();
    expect(sent.at(-1)).toEqual({ action: "unsubscribe", body: { endpoint: ENDPOINT } });
    expect(await browserState(page)).toEqual({ asked: 1, subscribed: false });
  });

  test("a refused save leaves nothing half on", async ({ page }) => {
    await prepare(page, { refuse: true });
    await page.getByRole("button", { name: "Turn on" }).click();
    await expect(page.getByText("Reminders are busy. Try again.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn on" })).toBeEnabled();
    expect((await browserState(page)).subscribed).toBe(false);
  });

  test("a blocked browser says how to allow them", async ({ page }) => {
    await prepare(page, { permission: "denied" });
    await expect(page.getByText("Notifications are blocked for this site.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn on" })).toHaveCount(0);
  });
});
