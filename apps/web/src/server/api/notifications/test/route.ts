import webpush from "web-push";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";

// Configure web-push with VAPID keys
if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_EMAIL) {
  const vapidEmail = process.env.VAPID_EMAIL;
  // Only configure VAPID if email is in correct format
  if (vapidEmail && (vapidEmail.startsWith("mailto:") || vapidEmail.startsWith("https://"))) {
    webpush.setVapidDetails(
      vapidEmail,
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );
  } else {
    console.warn(
      "VAPID_EMAIL should be a valid URL (mailto: or https://). Push notifications will be disabled."
    );
  }
}

export async function POST(req: Request) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
    }
    const { subscriptionId } = await req.json();
    const userId = authUser.userId;

    console.log("[Notifications] Sending test notification:", {
      subscriptionId,
      userId,
    });

    // Check if VAPID is configured
    if (!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)) {
      console.error("[Notifications] VAPID keys not configured");
      return HttpResponse.json(
        {
          success: false,
          error: "Push notification service not configured",
        },
        { status: 503 }
      );
    }

    if (!subscriptionId) {
      return HttpResponse.json(
        {
          success: false,
          error: "Subscription ID required",
        },
        { status: 400 }
      );
    }

    // Get the subscription from database using MongoDB
    const pushSubscriptionsCollection = getCollection("pushSubscriptions");
    // Only the caller's own subscription: no test pushes to strangers.
    const subscription = await pushSubscriptionsCollection.findOne({
      _id: subscriptionId,
      userId,
    });

    if (!subscription) {
      console.error("[Notifications] Subscription not found");
      return HttpResponse.json(
        {
          success: false,
          error: "Subscription not found",
        },
        { status: 404 }
      );
    }

    // Prepare the test notification payload
    const notificationPayload = {
      title: "Rebuzzle",
      body: "You're set. Daily puzzle emails go out around 4 PM UTC.",
      icon: "/icon-192x192.png",
      badge: "/icon-192x192.png",
      data: {
        url: "/",
        type: "test",
        timestamp: Date.now(),
      },
      actions: [
        {
          action: "play",
          title: "Open puzzle",
          icon: "/icon-192x192.png",
        },
      ],
      requireInteraction: false,
      silent: false,
      tag: "test-notification",
      vibrate: [100, 50, 100],
      timestamp: Date.now(),
    };

    // Create push subscription object
    const pushSubscription = {
      endpoint: subscription.endpoint,
      keys: {
        auth: subscription.auth,
        p256dh: subscription.p256dh,
      },
    };

    try {
      // Send the test notification
      await webpush.sendNotification(pushSubscription, JSON.stringify(notificationPayload), {
        TTL: 60 * 60, // 1 hour
        urgency: "normal",
      });

      console.log("[Notifications] Test notification sent successfully to:", subscriptionId);

      return HttpResponse.json({
        success: true,
        message: "Test notification sent successfully",
      });
    } catch (pushError) {
      console.error("[Notifications] Push error:", pushError);

      // Handle specific push service errors
      if (pushError && typeof pushError === "object" && "statusCode" in pushError) {
        const error = pushError as { statusCode: number };
        if (error.statusCode === 410 || error.statusCode === 404) {
          return HttpResponse.json(
            {
              success: false,
              error: "Subscription expired or invalid",
              details: "Please re-enable notifications",
            },
            { status: 410 }
          );
        }
      }

      return HttpResponse.json(
        {
          success: false,
          error: "Failed to send push notification",
          details: pushError instanceof Error ? pushError.message : "Unknown error",
        },
        { status: 500 }
      );
    }
  } catch (error: unknown) {
    console.error("[Notifications] Error sending test notification:", error);

    return HttpResponse.json(
      {
        success: false,
        error: "Failed to send test notification",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new HttpResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
