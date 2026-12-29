import type { ReminderHour } from "./reminder-hours";

/** Browser half of the daily reminder. Reading the state never asks for permission,
 * registers a worker or contacts a push service; only turnOnReminder does. */
export type ReminderState =
  | { status: "unavailable" }
  | { status: "unsupported" }
  | { status: "install" }
  | { status: "blocked" }
  | { status: "off" }
  | { status: "on"; hour: ReminderHour; timeZone: string; subscriptionId: string };

interface Reply {
  error?: string;
  enabled?: boolean;
  hour?: ReminderHour;
  timeZone?: string;
  subscriptionId?: string;
}

const API = "/api/notifications";
const RETRY = "The reminder could not be saved. Try again.";

async function post(action: string, body: object) {
  const response = await fetch(`${API}/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Reply;
  return { ok: response.ok, status: response.status, data };
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** A subscription made with an older server key can no longer be delivered to. */
function usesKey(subscription: PushSubscription, key: string): boolean {
  const used = subscription.options?.applicationServerKey;
  if (!used) return true;
  const current = new Uint8Array(used);
  const wanted = keyBytes(key);
  return current.length === wanted.length && current.every((byte, i) => byte === wanted[i]);
}

async function savedSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

function browserSupport(): "ready" | "install" | "unsupported" {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) {
    return "ready";
  }
  // iPhone and iPad only offer notifications to apps on the Home Screen.
  const isApple =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isInstalled = window.matchMedia("(display-mode: standalone)").matches;
  return isApple && !isInstalled ? "install" : "unsupported";
}

function onState({ hour, timeZone, subscriptionId }: Reply): ReminderState {
  if (!hour || !timeZone || !subscriptionId) throw new Error(RETRY);
  return { status: "on", hour, timeZone, subscriptionId };
}

function store(subscription: PushSubscription, hour: ReminderHour) {
  return post("subscribe", {
    subscription: subscription.toJSON(),
    dailyOptIn: true,
    hour,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

/** What this browser can offer right now, plus the server key needed to turn it on. */
export async function readReminder(): Promise<{ key: string; state: ReminderState }> {
  const response = await fetch(`${API}/vapid-public-key`);
  const data = response.ok ? ((await response.json()) as { vapidPublicKey?: string }) : {};
  const key = data.vapidPublicKey ?? "";
  if (!key) return { key, state: { status: "unavailable" } };

  const support = browserSupport();
  if (support !== "ready") return { key, state: { status: support } };
  if (Notification.permission === "denied") return { key, state: { status: "blocked" } };

  const subscription = await savedSubscription();
  if (!subscription || !usesKey(subscription, key)) return { key, state: { status: "off" } };
  const saved = await post("verify", { subscription: subscription.toJSON() });
  const isOn = saved.ok && saved.data.enabled;
  return { key, state: isOn ? onState(saved.data) : { status: "off" } };
}

/** Call straight from a tap: browsers only show the prompt for the player's own action. */
export async function turnOnReminder(key: string, hour: ReminderHour): Promise<ReminderState> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return { status: "blocked" };
  if (permission !== "granted") return { status: "off" };

  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const create = () =>
    pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });

  let subscription = await pushManager.getSubscription();
  if (subscription && !usesKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await create();
  let saved = await store(subscription, hour);
  if (saved.status === 409) {
    // Another account used this browser. Start again with an address of our own.
    await subscription.unsubscribe();
    subscription = await create();
    saved = await store(subscription, hour);
  }
  if (!saved.ok) {
    // Leave nothing half on: no saved reminder, no live browser subscription.
    await subscription.unsubscribe().catch(() => false);
    throw new Error(saved.data.error ?? RETRY);
  }
  return onState(saved.data);
}

export async function changeReminderHour(hour: ReminderHour): Promise<ReminderState> {
  const subscription = await savedSubscription();
  if (!subscription) return { status: "off" };
  const saved = await store(subscription, hour);
  if (!saved.ok) throw new Error(saved.data.error ?? RETRY);
  return onState(saved.data);
}

export async function turnOffReminder(): Promise<ReminderState> {
  const subscription = await savedSubscription();
  if (subscription) {
    // Dropping the browser side is enough to stop reminders. If the request is
    // lost, the push service reports the address as gone on the next send.
    await post("unsubscribe", { endpoint: subscription.endpoint }).catch(() => null);
    await subscription.unsubscribe();
  }
  return { status: "off" };
}

export async function sendTestReminder(subscriptionId: string): Promise<void> {
  const { ok, data } = await post("test", { subscriptionId });
  if (!ok) throw new Error(data.error ?? "The test could not be sent. Try again.");
}
