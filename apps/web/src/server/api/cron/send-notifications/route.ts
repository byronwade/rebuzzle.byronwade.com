import type { NewInAppNotification } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { authorizeCron } from "@/lib/cron/auth";
import { getAppUrl } from "@/lib/env";
import { HttpResponse } from "@/lib/http/response";
import { sendDailyPuzzleEmail } from "@/lib/notifications/email-service";
import {
  getActiveEmailRecipients,
  getInAppPuzzleRecipientIds,
} from "@/lib/notifications/subscribers";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" } as const;

/**
 * Afternoon puzzle-ready emails for the notification list.
 * Vercel cron uses GET — export both methods.
 */
async function handleSendPuzzleEmails() {
  console.log("[Notifications] Starting afternoon puzzle notification send...");

  const puzzlesCollection = getCollection("puzzles");
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const todaysPuzzle = await puzzlesCollection.findOne({
    publishedAt: { $gte: today },
  });

  if (!todaysPuzzle) {
    console.error("[Notifications] No puzzle found for today");
    return HttpResponse.json(
      { success: false, error: "No puzzle found for today" },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }

  const baseUrl = getAppUrl();
  const puzzleUrl = `${baseUrl}/`;
  const puzzleType = todaysPuzzle.puzzleType || "puzzle";
  const difficulty =
    typeof todaysPuzzle.difficulty === "string"
      ? todaysPuzzle.difficulty
      : `Level ${todaysPuzzle.difficulty}`;

  const recipients = await getActiveEmailRecipients();
  const emailSubscriptionsCollection = getCollection("emailSubscriptions");

  console.log(`[Notifications] Sending puzzle emails to ${recipients.length} subscribers`);

  const emailResults = {
    sent: 0,
    failed: 0,
    failures: [] as string[],
  };

  const BATCH_SIZE = 10;
  const BATCH_DELAY_MS = 1000;

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);

    const batchPromises = batch.map(async (recipient) => {
      const unsubscribeUrl = `${baseUrl}/unsubscribe?email=${encodeURIComponent(recipient.email)}`;
      const result = await sendDailyPuzzleEmail(recipient.email, puzzleUrl, {
        username: recipient.username,
        puzzleType,
        difficulty,
        unsubscribeUrl,
      });

      if (result.success) {
        await emailSubscriptionsCollection.updateOne(
          { email: recipient.email },
          { $set: { lastSentAt: new Date() } }
        );
        return { success: true as const, email: recipient.email };
      }
      return {
        success: false as const,
        email: recipient.email,
        error: result.error,
      };
    });

    const batchResults = await Promise.allSettled(batchPromises);
    for (const result of batchResults) {
      if (result.status === "fulfilled") {
        if (result.value.success) {
          emailResults.sent++;
        } else {
          emailResults.failed++;
          emailResults.failures.push(`${result.value.email}: ${result.value.error}`);
        }
      } else {
        emailResults.failed++;
        const failureText =
          result.reason instanceof Error ? result.reason.message : "Unknown error";
        emailResults.failures.push(`Batch item failed: ${failureText}`);
      }
    }

    if (i + BATCH_SIZE < recipients.length) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  const notificationsCollection = getCollection<NewInAppNotification>("inAppNotifications");
  const inAppResults = { created: 0, failed: 0 };
  // Inbox is for signed-in players — not gated on email opt-in.
  const userIds = new Set(await getInAppPuzzleRecipientIds());

  for (const userId of userIds) {
    try {
      // react-doctor-disable-next-line react-doctor/async-await-in-loop -- sequential by design: email/in-app batching is sequential to respect provider rate limits
      await notificationsCollection.insertOne({
        id: crypto.randomUUID(),
        userId,
        type: "puzzle_ready",
        title: "Today's puzzle",
        message: "Ready when you are.",
        link: puzzleUrl,
        read: false,
        createdAt: new Date(),
      });
      inAppResults.created++;
    } catch (error) {
      inAppResults.failed++;
      console.error(`[Notifications] Failed in-app notification for ${userId}:`, error);
    }
  }

  console.log("[Notifications] Afternoon puzzle emails completed:", {
    emails: emailResults,
    inApp: inAppResults,
  });

  return HttpResponse.json(
    {
      success: true,
      message: "Puzzle notifications sent",
      results: { emails: emailResults, inApp: inAppResults },
    },
    { headers: PRIVATE_NO_STORE }
  );
}

export async function GET(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return auth.response;
  try {
    return await handleSendPuzzleEmails();
  } catch (error) {
    console.error("[Notifications] Error in notification cron:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to send notifications",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
