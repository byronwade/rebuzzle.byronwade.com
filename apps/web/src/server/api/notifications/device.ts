import { createHash } from "node:crypto";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { rateLimit } from "@/lib/middleware/rate-limit";
import {
  type BrowserReminder,
  nextReminder,
  pushCredentials,
  sendBrowserPush,
  supportedEndpoint,
  validBrowserKeys,
} from "@/lib/notifications/browser-push";
import { type ReminderHour, reminderHours } from "@/lib/notifications/reminder-hours";

type Operation = "subscribe" | "verify" | "unsubscribe" | "test";
type RequestBody = {
  subscription?: { endpoint?: unknown; keys?: unknown };
  endpoint?: unknown;
  subscriptionId?: unknown;
  dailyOptIn?: unknown;
  hour?: unknown;
  timeZone?: unknown;
};

const changes = rateLimit({ name: "daily-reminder", windowMs: 15 * 60 * 1000, maxRequests: 30 });
const tests = rateLimit({ name: "daily-reminder-test", windowMs: 60 * 60 * 1000, maxRequests: 5 });
const response = (data: object, status = 200) =>
  HttpResponse.json(
    { success: status < 400, ...data },
    { status, headers: { "Cache-Control": "private, no-store" } }
  );
const badRequest = () => response({ error: "Check the reminder details and try again." }, 400);
const unavailable = () =>
  response({ error: "Browser reminders are temporarily unavailable." }, 503);

export function OPTIONS() {
  return new HttpResponse(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
}

export function deviceHandler(operation: Operation) {
  return async (req: Request) => {
    try {
      const origin = req.headers.get("origin");
      if (
        (origin && origin !== new URL(req.url).origin) ||
        req.headers.get("sec-fetch-site") === "cross-site"
      )
        return response({ error: "Use this browser’s settings page." }, 403);
      const player = await getAuthenticatedUser(req);
      if (!player?.userId)
        return response({ error: "Open a daily puzzle to start a player session." }, 401);
      const { userId } = player;
      if (operation === "subscribe" || operation === "test") {
        const limit = await (operation === "test" ? tests : changes)(req);
        if (limit && !limit.success)
          return response({ error: "Please wait before trying again." }, 429);
      }
      if (
        req.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json" ||
        Number(req.headers.get("content-length")) > 4096
      )
        return badRequest();
      const raw = await req.text();
      if (raw.length > 4096) return badRequest();
      let body: RequestBody;
      try {
        body = JSON.parse(raw);
      } catch {
        return badRequest();
      }
      if (!body || typeof body !== "object") return badRequest();
      const devices = getCollection<BrowserReminder>("pushSubscriptions");
      if (operation === "test") {
        const id = body.subscriptionId;
        if (typeof id !== "string" || !id || id.length > 128) return badRequest();
        if (!pushCredentials()) return unavailable();
        const device = await devices.findOne({ userId, id, dailyOptIn: true });
        if (!device) return response({ error: "No reminder is active here." }, 404);
        const outcome = await sendBrowserPush(device, "test");
        if (outcome === "sent") return response({ message: "Test sent to the push service." });
        if (outcome === "expired" || outcome === "invalid") {
          await devices.deleteOne({ _id: device._id, userId, updatedAt: device.updatedAt });
          return response({ error: "Please enable this browser again." }, 410);
        }
        return unavailable();
      }
      const endpoint = body.subscription?.endpoint ?? body.endpoint;
      if (!supportedEndpoint(endpoint)) return badRequest();
      const _id = `browser-${createHash("sha256").update(endpoint).digest("hex")}`;
      if (operation === "unsubscribe") {
        const deleted = await devices.deleteOne({ _id, userId, endpoint });
        if (!deleted.acknowledged) return unavailable();
        return response({ enabled: false });
      }
      const keys = body.subscription?.keys;
      if (!validBrowserKeys(keys)) return badRequest();
      const auth = keys.auth;
      const p256dh = keys.p256dh;
      if (operation === "verify") {
        const saved = await devices.findOne(
          { _id, endpoint, auth, p256dh, dailyOptIn: true },
          { projection: { _id: 0, id: 1, hour: 1, timeZone: 1, userId: 1, updatedAt: 1 } }
        );
        if (!saved) return response({ enabled: false });
        const { id, hour } = saved;
        let { timeZone } = saved;
        if (saved.userId !== userId) {
          // Only this browser knows its address and keys. A reminder chosen here, often before
          // signing in, follows the player who uses it now and skips the days they have played.
          const now = new Date();
          timeZone = await resolveStableJourneyTimeZone(userId, timeZone);
          // Only move the version we checked. Another tab can change the reminder or
          // sign in to a different account while we look up the player's time zone.
          const moved = await devices.updateOne(
            {
              _id,
              endpoint,
              auth,
              p256dh,
              dailyOptIn: true,
              id,
              userId: saved.userId,
              updatedAt: saved.updatedAt,
            },
            {
              $set: {
                userId,
                timeZone,
                nextReminderAt: nextReminder(now, timeZone, hour),
                updatedAt: now,
              },
            }
          );
          if (!moved.matchedCount) return response({ enabled: false });
        }
        return response({ enabled: true, subscriptionId: id, hour, timeZone });
      }
      if (
        body.dailyOptIn !== true ||
        !reminderHours.includes(body.hour as ReminderHour) ||
        typeof body.timeZone !== "string" ||
        body.timeZone.length > 80
      )
        return badRequest();
      if (!pushCredentials()) return unavailable();
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: body.timeZone });
      } catch {
        return badRequest();
      }
      const hour = body.hour as ReminderHour;
      const timeZone = await resolveStableJourneyTimeZone(userId, body.timeZone);
      const now = new Date();
      const id = crypto.randomUUID();
      // The endpoint digest makes a single device unique without exposing its
      // URL in duplicate-key errors. Only its authenticated owner can update it.
      const saved = await devices.updateOne(
        { _id, userId },
        {
          $set: {
            endpoint,
            auth,
            p256dh,
            dailyOptIn: true,
            hour,
            timeZone,
            id,
            updatedAt: now,
            nextReminderAt: nextReminder(now, timeZone, hour),
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true }
      );
      if (!saved.acknowledged) return unavailable();
      return response({ enabled: true, hour, timeZone, subscriptionId: id });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        return response(
          { error: "Reset this browser’s notification permission and try again." },
          409
        );
      }
      return unavailable();
    }
  };
}
