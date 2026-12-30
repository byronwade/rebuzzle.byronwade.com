import type { PushSubscription, PuzzleAttempt, UserStats } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { type ReminderPace, reminderPace } from "./pace";
import { puzzleToAnnounce } from "./puzzle-to-announce";
import { type ReminderHour, reminderHours } from "./reminder-hours";

export interface BrowserReminder extends PushSubscription {
  _id: string;
  userId: string;
  dailyOptIn: true;
  timeZone: string;
  hour: ReminderHour;
  nextReminderAt: Date;
  updatedAt: Date;
  lastDailyKey?: string;
}

const HOUR = 3_600_000;
const publicKeyPattern = /^B[A-Za-z0-9_-]{86}$/;
const shortKey = /^[A-Za-z0-9_-]{22}$/;
export function pushCredentials() {
  const subject =
    process.env.VAPID_EMAIL || process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL;
  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (
    !subject ||
    !publicKey ||
    !privateKey ||
    !publicKeyPattern.test(publicKey) ||
    !/^[A-Za-z0-9_-]{43}$/.test(privateKey)
  )
    return null;
  if (!/^mailto:[^\s@]+@[^\s@]+$/i.test(subject)) {
    try {
      const url = new URL(subject);
      if (url.protocol !== "https:" || url.username || url.password) return null;
    } catch {
      return null;
    }
  }
  return { subject, publicKey, privateKey };
}

// Only browser-operated Web Push services may receive an encrypted payload.
// Check this before ownership changes and again before egress for older data.
export function supportedEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 2048 || /[\s\\]/.test(endpoint))
    return false;
  try {
    const url = new URL(endpoint);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.hash ||
      url.pathname === "/"
    )
      return false;
    const host = url.hostname;
    return (
      host === "fcm.googleapis.com" ||
      host === "web.push.apple.com" ||
      host === "updates.push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

interface BrowserKeys {
  auth: string;
  p256dh: string;
}
export function validBrowserKeys(keys: unknown): keys is BrowserKeys {
  if (!keys || typeof keys !== "object") return false;
  const { auth, p256dh } = keys as Partial<BrowserKeys>;
  return (
    typeof auth === "string" &&
    shortKey.test(auth) &&
    typeof p256dh === "string" &&
    publicKeyPattern.test(p256dh)
  );
}

const localClock = (timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" });

/** First hourly trigger in the selected local hour. Calendar conversion on
 * each side of a DST transition avoids a fixed 24-hour drift. */
export function nextReminder(now: Date, timeZone: string, hour: ReminderHour) {
  const clock = localClock(timeZone);
  const start = Math.floor(now.getTime() / HOUR) * HOUR;
  for (let i = 1; i <= 50; i++) {
    const slot = new Date(start + i * HOUR);
    if (Number(clock.format(slot)) === hour) return slot;
  }
  throw new Error("No reminder time available");
}

export async function sendBrowserPush(record: BrowserReminder, kind: ReminderPace | "test") {
  const credentials = pushCredentials();
  if (!credentials) return "unavailable";
  if (!record.dailyOptIn || !supportedEndpoint(record.endpoint) || !validBrowserKeys(record))
    return "invalid";
  try {
    const { default: webpush } = await import("web-push");
    const details = webpush.generateRequestDetails(
      {
        endpoint: record.endpoint,
        keys: { auth: record.auth, p256dh: record.p256dh },
      },
      JSON.stringify({ kind }),
      {
        TTL: kind === "test" ? 60 : 1800,
        urgency: "low",
        vapidDetails: credentials,
      }
    );
    // Use web-push for payload encryption and signing, and the Worker fetch
    // transport for timeouts and redirect handling.
    const headers = new Headers();
    for (const [name, value] of Object.entries(details.headers)) {
      if (name.toLowerCase() !== "content-length") headers.set(name, String(value));
    }
    const response = await fetch(record.endpoint, {
      method: "POST",
      headers,
      body: Uint8Array.from(details.body),
      redirect: "error",
      signal: AbortSignal.timeout(7500),
    });
    await response.body?.cancel().catch(() => {});
    if (response.status === 404 || response.status === 410) return "expired";
    return response.ok ? "sent" : "failed";
  } catch {
    // A web-push error may include keys, endpoint or the provider's response.
    return "failed";
  }
}

export async function runDueReminders(now = new Date()) {
  const results = {
    sent: 0,
    skipped: 0,
    failed: 0,
    expired: 0,
    configured: Boolean(pushCredentials()),
  };
  if (!results.configured) return results;
  const devices = getCollection<BrowserReminder>("pushSubscriptions");
  const due = devices.find(
    { dailyOptIn: true, nextReminderAt: { $lte: now } },
    {
      batchSize: 40,
      projection: {
        _id: 1,
        id: 1,
        userId: 1,
        endpoint: 1,
        auth: 1,
        p256dh: 1,
        dailyOptIn: 1,
        timeZone: 1,
        hour: 1,
        nextReminderAt: 1,
        updatedAt: 1,
        lastDailyKey: 1,
      },
    }
  );
  // A batch normally needs one publication lookup and two queries for activity.
  // Stream small batches and bound concurrent outbound requests.
  const nextSlots = new Map<string, Date>();
  const boards = new Map<string, boolean>();
  const processBatch = async (batch: BrowserReminder[]) => {
    const byDay = new Map<string, BrowserReminder[]>();
    for (const row of batch) {
      try {
        if (
          !row.dailyOptIn ||
          !row.userId ||
          !reminderHours.includes(row.hour) ||
          !row.timeZone ||
          !(row.nextReminderAt instanceof Date)
        ) {
          results.skipped++;
          continue;
        }
        const day = getLocalPuzzleDate(now, row.timeZone);
        const group = byDay.get(day) ?? [];
        group.push(row);
        byDay.set(day, group);
      } catch {
        results.failed++;
      }
    }
    for (const [day, rows] of byDay) {
      if (!boards.has(day)) boards.set(day, Boolean(await puzzleToAnnounce(day)));
      const userId = { $in: rows.map((r) => r.userId) };
      const [played, stats] = boards.get(day)
        ? await Promise.all([
            getCollection<PuzzleAttempt>("puzzleAttempts")
              .find({ puzzleDate: day, userId }, { projection: { _id: 0, userId: 1 } })
              .toArray(),
            getCollection<UserStats>("userStats")
              .find({ userId }, { projection: { _id: 0, userId: 1, lastPlayDate: 1 } })
              .toArray(),
          ])
        : [[], []];
      const activePlayers = new Set(played.map((r) => r.userId));
      const lastPlayed = new Map(stats.map((r) => [r.userId, r.lastPlayDate]));
      for (let i = 0; i < rows.length; i += 4) {
        await Promise.all(
          rows.slice(i, i + 4).map(async (row) => {
            try {
              const slotKey = `${row.timeZone}-${row.hour}`;
              const next = nextSlots.get(slotKey) ?? nextReminder(now, row.timeZone, row.hour);
              nextSlots.set(slotKey, next);
              const delay = now.getTime() - row.nextReminderAt.getTime();
              const seen = [lastPlayed.get(row.userId), row.updatedAt];
              const pace = reminderPace(
                day,
                seen.flatMap((date) => (date ? [getLocalPuzzleDate(date, row.timeZone)] : []))
              );
              const eligible =
                boards.get(day) &&
                pace &&
                !activePlayers.has(row.userId) &&
                row.lastDailyKey !== day &&
                delay >= 0 &&
                delay < HOUR &&
                Number(localClock(row.timeZone).format(now)) === row.hour;
              // Claim before delivery. A lost provider response is preferable
              // to repeating a reminder. Honor rescheduling and revocation races.
              const owner = {
                _id: row._id,
                userId: row.userId,
                updatedAt: row.updatedAt,
                dailyOptIn: true as const,
              };
              const claim = await devices.updateOne(
                {
                  ...owner,
                  nextReminderAt: row.nextReminderAt,
                  ...(eligible ? { lastDailyKey: { $ne: day } } : {}),
                },
                {
                  $set: { nextReminderAt: next, ...(eligible ? { lastDailyKey: day } : {}) },
                }
              );
              if (!eligible || !claim.modifiedCount) {
                results.skipped++;
                return;
              }
              const outcome = await sendBrowserPush(row, pace);
              if (outcome === "expired" || outcome === "invalid") {
                await devices.deleteOne(owner);
                results.expired++;
              } else if (outcome === "sent") results.sent++;
              else results.failed++;
            } catch {
              results.failed++;
            }
          })
        );
      }
    }
  };
  const batch: BrowserReminder[] = [];
  for await (const device of due) {
    batch.push(device);
    if (batch.length === 40) await processBatch(batch.splice(0));
  }
  if (batch.length) await processBatch(batch);
  return results;
}
