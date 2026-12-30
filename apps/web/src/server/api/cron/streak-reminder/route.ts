import type { UserStats } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { authorizeCron } from "@/lib/cron/auth";
import { getAppUrl } from "@/lib/env";
import { hasPlayedToday, resolveCurrentStreak } from "@/lib/game/retention-stats";
import { HttpResponse } from "@/lib/http/response";
import { deliverEmails, logDeliveryFailure } from "@/lib/notifications/deliver";
import { sendStreakAtRiskEmail } from "@/lib/notifications/email-service";
import { getActiveEmailRecipients } from "@/lib/notifications/subscribers";

const headers = { "Cache-Control": "private, no-store" };
const MIN_STREAK = 3;
const DAY_MS = 86_400_000;

/** Live streaks of at least three days with no play yet on the player's own day, by player. */
async function streaksWaiting(ids: string[], now: Date): Promise<Map<string, number>> {
  const lapsedBefore = new Date(now.getTime() - 30 * DAY_MS);
  const waiting = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 500) {
    const candidates = await getCollection<UserStats>("userStats")
      .find({
        userId: { $in: ids.slice(i, i + 500) },
        streak: { $gte: MIN_STREAK },
        lastPlayDate: { $gte: lapsedBefore },
      })
      .toArray();
    for (const stats of candidates) {
      if (hasPlayedToday(stats, now)) continue;
      // A streak that already ended on missed days is not waiting for anyone.
      const streak = resolveCurrentStreak(stats, now);
      if (streak >= MIN_STREAK) waiting.set(stats.userId, streak);
    }
  }
  return waiting;
}

/** Evening email for players who chose the streak reminder. */
async function sendStreakReminders(now: Date) {
  const chosen = await getActiveEmailRecipients("streak");
  const ids = Array.from(new Set(chosen.flatMap(({ userId }) => (userId ? [userId] : []))));
  const waiting = await streaksWaiting(ids, now);
  const recipients = chosen.filter(({ userId }) => userId && waiting.has(userId));

  const puzzleUrl = new URL("/", getAppUrl()).href;
  const results = await deliverEmails(recipients, {
    choice: "streak",
    now,
    send: ({ email, username, userId }) =>
      sendStreakAtRiskEmail(email, {
        username,
        currentStreak: waiting.get(userId ?? "") ?? MIN_STREAK,
        puzzleUrl,
      }),
  });

  return HttpResponse.json(
    { success: true, results: { ...results, usersAtRisk: recipients.length } },
    { headers }
  );
}

export async function GET(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return auth.response;
  try {
    return await sendStreakReminders(new Date());
  } catch (error) {
    logDeliveryFailure("streak reminder", error);
    return HttpResponse.json(
      { success: false, error: "Streak reminder delivery unavailable." },
      { status: 503, headers }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
