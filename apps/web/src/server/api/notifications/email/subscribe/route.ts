import type { NewEmailSubscription } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { rateLimit } from "@/lib/middleware/rate-limit";
import { isEmailChoice } from "@/lib/notifications/email-preference";
import { sendNotificationWelcomeEmail } from "@/lib/notifications/email-service";
import { isGuestAddress } from "@/lib/notifications/subscribers";

// Each new subscription sends a welcome email, so cap it per IP.
const subscribeLimit = rateLimit({
  name: "email-subscribe",
  windowMs: 60 * 60 * 1000,
  maxRequests: 10,
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalid = (error: string) => HttpResponse.json({ success: false, error }, { status: 400 });

export async function POST(req: Request) {
  const limit = await subscribeLimit(req);
  if (limit && !limit.success) {
    return HttpResponse.json(
      { success: false, error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } }
    );
  }

  try {
    const { email, preference } = (await req.json()) as { email?: unknown; preference?: unknown };
    // The owner comes from the session; a userId in the body is ignored.
    const player = await getAuthenticatedUser(req);
    const userId = player?.userId;

    if (typeof email !== "string" || !EMAIL.test(email.trim()) || isGuestAddress(email)) {
      return invalid("Valid email address is required");
    }
    // Older clients send no preference and keep whatever is saved.
    if (preference !== undefined && !isEmailChoice(preference)) {
      return invalid("Choose one of the listed emails");
    }
    if (preference === "streak" && !userId) {
      return invalid("Play a daily puzzle first so there is a streak to watch");
    }

    const address = email.toLowerCase().trim();
    const subscriptions = getCollection<NewEmailSubscription>("emailSubscriptions");
    const existing = await subscriptions.findOne({ email: address });

    if (existing) {
      // Only its reader can turn a subscription back on, change it or link it to
      // an account. Everyone gets the same reply, so addresses can't be probed.
      const isReader =
        player?.email.toLowerCase() === address || Boolean(userId && existing.userId === userId);
      if (isReader) {
        await subscriptions.updateOne(
          { email: address },
          {
            $set: {
              enabled: true,
              // Never move a subscription to a different account.
              userId: existing.userId || userId,
              ...(preference ? { emailPreference: preference } : {}),
              updatedAt: new Date(),
            },
          }
        );
      }
      return HttpResponse.json({
        success: true,
        message: "Email notifications enabled",
        subscriptionId: existing.id,
      });
    }

    const now = new Date();
    const created: NewEmailSubscription = {
      id: crypto.randomUUID(),
      email: address,
      userId,
      enabled: true,
      emailPreference: preference ?? "daily",
      createdAt: now,
      updatedAt: now,
    };
    await subscriptions.insertOne(created);

    // The subscription stands even if its welcome email does not go out.
    await sendNotificationWelcomeEmail(address, preference).catch(() => {
      console.warn("[Notifications] Welcome email failed");
    });

    return HttpResponse.json({
      success: true,
      message: "Email notifications enabled",
      subscriptionId: created.id,
    });
  } catch (error) {
    // Database errors can quote the address, so log the kind and not the text.
    console.error("[Notifications] Subscribe error:", error instanceof Error ? error.name : "");
    return HttpResponse.json(
      { success: false, error: "Failed to enable email notifications" },
      { status: 500 }
    );
  }
}
