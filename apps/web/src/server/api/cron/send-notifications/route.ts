import type { InAppNotification, PuzzleAttempt, UserStats } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { authorizeCron } from "@/lib/cron/auth";
import { getDifficultyName } from "@/lib/difficulty";
import { getAppUrl } from "@/lib/env";
import { getLocalPuzzleDate, isValidIanaTimeZone } from "@/lib/game/daily-lock";
import { utcDateKey } from "@/lib/game/retention-stats";
import { HttpResponse } from "@/lib/http/response";
import { runDueReminders } from "@/lib/notifications/browser-push";
import { deliverEmails, logDeliveryFailure } from "@/lib/notifications/deliver";
import { sendDailyPuzzleEmail } from "@/lib/notifications/email-service";
import { reminderPace } from "@/lib/notifications/pace";
import { puzzleToAnnounce } from "@/lib/notifications/puzzle-to-announce";
import {
  type EmailRecipient,
  getActiveEmailRecipients,
  getInAppPuzzleRecipients,
} from "@/lib/notifications/subscribers";

const headers = { "Cache-Control": "private, no-store" };

/** Players who already took a scored turn today do not need a reminder. */
async function playersWhoStarted(day: string, ids: string[]): Promise<Set<string>> {
  const played = new Set<string>();
  for (let i = 0; i < ids.length; i += 500) {
    const attempted = await getCollection<PuzzleAttempt>("puzzleAttempts").distinct("userId", {
      puzzleDate: day,
      userId: { $in: ids.slice(i, i + 500) },
    });
    for (const id of attempted) played.add(id);
  }
  return played;
}

type PlayerStats = Pick<UserStats, "xp" | "lastPlayDate">;

/** XP for the line about their next level, and when they last finished a daily. */
async function statsByPlayer(ids: string[]): Promise<Map<string, PlayerStats>> {
  const found = new Map<string, PlayerStats>();
  for (let i = 0; i < ids.length; i += 500) {
    const stats = await getCollection<UserStats>("userStats")
      .find(
        { userId: { $in: ids.slice(i, i + 500) } },
        { projection: { _id: 0, userId: 1, xp: 1, lastPlayDate: 1 } }
      )
      .toArray();
    for (const { userId, ...rest } of stats) found.set(userId, rest);
  }
  return found;
}

/** One inbox note per player and day, however often the job is retried. */
async function writeInbox(
  ids: string[],
  skipped: Set<string>,
  dayFor: (userId: string) => string,
  link: string,
  now: Date
) {
  const collection = getCollection<InAppNotification>("inAppNotifications");
  const totals = { created: 0, skipped: 0, failed: 0 };
  for (let i = 0; i < ids.length; i += 400) {
    const batch = ids.slice(i, i + 400);
    const writes = batch
      .filter((id) => !skipped.has(id))
      .map((userId) => ({
        updateOne: {
          filter: { _id: ["ready", dayFor(userId), userId].join("/") },
          update: {
            $setOnInsert: {
              id: crypto.randomUUID(),
              userId,
              type: "puzzle_ready" as const,
              puzzleDate: dayFor(userId),
              title: "Today’s puzzle",
              message: "Ready when you are.",
              link,
              read: false,
              createdAt: now,
            },
          },
          upsert: true,
        },
      }));
    if (!writes.length) {
      totals.skipped += batch.length;
      continue;
    }
    try {
      const result = await collection.bulkWrite(writes, { ordered: false });
      totals.created += result.upsertedCount;
      totals.skipped += batch.length - result.upsertedCount;
    } catch {
      totals.failed += writes.length;
      totals.skipped += batch.length - writes.length;
    }
  }
  return totals;
}

async function sendPuzzleReminders(now: Date) {
  const day = utcDateKey(now);
  const puzzle = await puzzleToAnnounce(day);
  if (!puzzle) {
    return HttpResponse.json(
      { success: false, error: "No active daily puzzle." },
      { status: 503, headers }
    );
  }

  const puzzleUrl = new URL("/", getAppUrl()).href;
  const [recipients, inboxes] = await Promise.all([
    getActiveEmailRecipients("daily"),
    getInAppPuzzleRecipients(now),
  ]);

  // The game stores attempts against the account's fixed reset zone. Reuse the
  // existing member lookups and batch by board, even when many zones share it.
  const zones = new Map(inboxes);
  for (const { userId, journeyTimeZone } of recipients) {
    if (userId && !zones.get(userId)) zones.set(userId, journeyTimeZone);
  }
  const days = new Map([["UTC", day]]);
  const byDay = new Map<string, string[]>();
  for (const [id, zone] of zones) {
    if (zone && !days.has(zone) && isValidIanaTimeZone(zone)) {
      days.set(zone, getLocalPuzzleDate(now, zone));
    }
    const localDay = days.get(zone ?? "") ?? day;
    const group = byDay.get(localDay) ?? [];
    group.push(id);
    byDay.set(localDay, group);
  }
  const dayFor = (id?: string) => days.get((id && zones.get(id)) || "UTC") ?? day;
  const difficulties = new Map([[day, getDifficultyName(puzzle.difficulty)]]);
  const skipped = new Set<string>();
  let missingPuzzle = false;
  for (const [localDay, ids] of byDay) {
    if (localDay !== day) {
      const localPuzzle = await puzzleToAnnounce(localDay);
      if (!localPuzzle) {
        // Other boards can still be delivered. Leave this group unclaimed for retry.
        missingPuzzle = true;
        for (const id of ids) skipped.add(id);
        continue;
      }
      difficulties.set(localDay, getDifficultyName(localPuzzle.difficulty));
    }
    for (const id of await playersWhoStarted(localDay, ids)) skipped.add(id);
  }
  const stats = await statsByPlayer(
    recipients.flatMap(({ userId }) => (userId && !skipped.has(userId) ? [userId] : []))
  );
  const paceFor = ({ userId, since }: EmailRecipient) => {
    // Nothing tells us whether a reader without an account still plays, so they
    // keep the daily email they asked for.
    if (!userId) return "daily";
    if (skipped.has(userId)) return null;
    const zone = zones.get(userId);
    const dateKey = (date: Date) =>
      zone && zone !== "UTC" && days.has(zone) ? getLocalPuzzleDate(date, zone) : utcDateKey(date);
    const seen = [stats.get(userId)?.lastPlayDate, since];
    return reminderPace(
      dayFor(userId),
      seen.flatMap((date) => (date ? [dateKey(date)] : []))
    );
  };

  const paces = new Map(recipients.map((reader) => [reader, paceFor(reader)] as const));
  const emails = await deliverEmails(recipients, {
    choice: "daily",
    now,
    skip: (reader) => !paces.get(reader),
    send: (reader) =>
      sendDailyPuzzleEmail(reader.email, puzzleUrl, {
        username: reader.username,
        difficulty: difficulties.get(dayFor(reader.userId)),
        xp: reader.userId ? stats.get(reader.userId)?.xp : undefined,
        pace: paces.get(reader) ?? undefined,
      }),
  });
  const inApp = await writeInbox(Array.from(inboxes.keys()), skipped, dayFor, puzzleUrl, now);

  const success = !missingPuzzle && !emails.failed && !inApp.failed;
  return HttpResponse.json(
    { success, results: { emails, inApp } },
    { status: success ? 200 : 503, headers }
  );
}

export async function GET(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return auth.response;
  try {
    const now = new Date();
    if (new URL(request.url).searchParams.get("channel") === "browser") {
      const browser = await runDueReminders(now);
      return HttpResponse.json(
        { success: browser.failed === 0, results: { browser } },
        { status: browser.failed ? 503 : 200, headers }
      );
    }
    return await sendPuzzleReminders(now);
  } catch (error) {
    logDeliveryFailure("daily reminder", error);
    return HttpResponse.json(
      { success: false, error: "Reminder delivery unavailable." },
      { status: 503, headers }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
