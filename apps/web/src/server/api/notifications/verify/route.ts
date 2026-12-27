import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { type HttpRequest, HttpResponse } from "@/lib/http/response";

export async function POST(req: HttpRequest) {
  try {
    // Get subscription data from request body
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const userId = authUser.userId;
    const email = authUser.email;
    const { subscription } = await req.json();
    console.log("[Notifications] Verifying subscription:", {
      hasSubscription: !!subscription,
      email,
      userId,
    });

    if (!(subscription?.endpoint && subscription?.keys?.auth && subscription?.keys?.p256dh)) {
      console.log("[Notifications] Invalid subscription data:", {
        subscription,
      });
      return HttpResponse.json(
        {
          error: "Invalid subscription data",
          details: {
            hasEndpoint: !!subscription?.endpoint,
            hasAuth: !!subscription?.keys?.auth,
            hasP256dh: !!subscription?.keys?.p256dh,
          },
        },
        { status: 400 }
      );
    }

    // Create user identifier - use userId if authenticated, otherwise use email
    const userIdentifier = userId || email;
    if (!userIdentifier) {
      return HttpResponse.json({ error: "User ID or email required" }, { status: 400 });
    }

    // Look up existing subscription using MongoDB
    const pushSubscriptionsCollection = getCollection("pushSubscriptions");
    const existingSubscription = await pushSubscriptionsCollection.findOne({
      $or: [{ userId: userIdentifier }, { email: userIdentifier }],
      endpoint: subscription.endpoint,
    });

    if (!existingSubscription) {
      console.log("[Notifications] No existing subscription found");
      return HttpResponse.json({
        success: false,
        error: "No subscription found for this user and endpoint",
      });
    }

    if (existingSubscription) {
      // Verify the subscription keys match
      const keysMatch =
        existingSubscription.auth === subscription.keys.auth &&
        existingSubscription.p256dh === subscription.keys.p256dh;

      if (keysMatch) {
        console.log("[Notifications] Subscription verified:", existingSubscription.id);
        return HttpResponse.json({
          success: true,
          subscriptionId: existingSubscription.id,
          verified: true,
        });
      }
      // Keys don't match, update them using upsert
      const updateResult = await pushSubscriptionsCollection.replaceOne(
        { endpoint: subscription.endpoint },
        {
          userId: userIdentifier,
          endpoint: subscription.endpoint,
          auth: subscription.keys.auth,
          p256dh: subscription.keys.p256dh,
          createdAt: new Date(),
        },
        { upsert: true }
      );

      if (!updateResult.acknowledged) {
        return HttpResponse.json(
          {
            error: "Failed to update subscription",
          },
          { status: 500 }
        );
      }

      console.log("[Notifications] Subscription updated successfully");
      return HttpResponse.json({
        success: true,
        verified: true,
        updated: true,
      });
    }
    // Subscription not found, return 410 to trigger re-subscription
    console.log("[Notifications] Subscription not found for user:", userIdentifier);
    return HttpResponse.json(
      {
        error: "Subscription not found",
        details: "Please re-subscribe to notifications",
      },
      { status: 410 }
    );
  } catch (err: unknown) {
    const error = err as Error;
    console.error("[Notifications] Error details:", {
      name: error.name,
      message: error.message,
      stack: error.stack,
    });
    return HttpResponse.json(
      {
        error: "Failed to verify subscription",
        details: error.message,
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
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
