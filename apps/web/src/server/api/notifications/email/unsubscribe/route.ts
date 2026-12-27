import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";

/**
 * POST /api/notifications/email/unsubscribe
 * Unsubscribe from email notifications
 * Requires authentication - users can only unsubscribe their own email
 */
export async function POST(req: Request) {
  try {
    // Require authentication
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { email, userId } = await req.json();

    if (!(email || userId)) {
      return HttpResponse.json(
        { success: false, error: "Email or user ID is required" },
        { status: 400 }
      );
    }

    // Security: Verify user can only unsubscribe their own email/userId
    if (userId && userId !== authUser.userId) {
      return HttpResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    if (email && email.toLowerCase().trim() !== authUser.email.toLowerCase()) {
      return HttpResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const subscriptionsCollection = getCollection("emailSubscriptions");

    // Use updateOne instead of updateMany to only affect the specific user's subscription
    const result = await subscriptionsCollection.updateOne(
      { userId: authUser.userId },
      {
        $set: {
          enabled: false,
          updatedAt: new Date(),
        },
      }
    );

    return HttpResponse.json({
      success: true,
      message: "Email notifications disabled",
      updated: result.modifiedCount,
    });
  } catch (error) {
    console.error("[Notifications] Unsubscribe error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to disable email notifications",
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/notifications/email/unsubscribe
 * One-click unsubscribe via email link
 * Security: Uses updateOne to prevent bulk operations, returns consistent response to prevent enumeration
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email");
    const userId = searchParams.get("userId");
    const wantsJson =
      searchParams.get("format") === "json" ||
      (req.headers.get("accept") || "").includes("application/json");

    if (!(email || userId)) {
      if (wantsJson) {
        return HttpResponse.json(
          { success: false, error: "Email or user ID is required" },
          { status: 400 }
        );
      }
      return HttpResponse.redirect(new URL("/unsubscribe?error=missing-params", req.url));
    }

    const subscriptionsCollection = getCollection("emailSubscriptions");

    // Build query - only one identifier at a time to prevent bulk operations
    const query: { email?: string; userId?: string } = {};
    if (userId) {
      query.userId = userId;
    } else if (email) {
      query.email = email.toLowerCase().trim();
    }

    await subscriptionsCollection.updateOne(query, {
      $set: {
        enabled: false,
        updatedAt: new Date(),
      },
    });

    // Always succeed outwardly to prevent email enumeration
    if (wantsJson) {
      return HttpResponse.json({
        success: true,
        message: "Email notifications disabled",
      });
    }
    return HttpResponse.redirect(new URL("/unsubscribe?success=true", req.url));
  } catch (error) {
    console.error("[Notifications] Unsubscribe error:", error);
    const wantsJson =
      new URL(req.url).searchParams.get("format") === "json" ||
      (req.headers.get("accept") || "").includes("application/json");
    if (wantsJson) {
      return HttpResponse.json(
        { success: false, error: "Failed to disable email notifications" },
        { status: 500 }
      );
    }
    return HttpResponse.redirect(new URL("/unsubscribe?error=server-error", req.url));
  }
}
