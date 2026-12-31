import type { EmailSubscription } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { savedEmailChoice } from "@/lib/notifications/email-preference";
import { ownSubscriptions } from "@/lib/notifications/subscribers";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const email = searchParams.get("email");

    if (!(userId || email)) {
      return HttpResponse.json(
        { success: false, error: "User ID or email is required" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Security: Verify authentication - user can only check their own subscription
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Verify the requested userId/email matches the authenticated user
    if (userId && authUser.userId !== userId) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }
    if (email && authUser.email.toLowerCase() !== email.toLowerCase().trim()) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // A player can hold one subscription by account and another by address.
    // Report the active one, since that is the one sending email.
    const subscription = await getCollection<EmailSubscription>("emailSubscriptions").findOne(
      ownSubscriptions(authUser),
      { sort: { enabled: -1, updatedAt: -1 } }
    );

    return HttpResponse.json(
      {
        success: true,
        enabled: Boolean(subscription?.enabled),
        // Shown back only to the session that owns the subscription.
        email: subscription?.enabled ? subscription.email : undefined,
        preference: savedEmailChoice(subscription?.emailPreference),
        subscriptionId: subscription?.id,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("[Notifications] Status check error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to check subscription status",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
