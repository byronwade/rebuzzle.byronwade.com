import type { InAppNotification, NewInAppNotification, PuzzleAttempt } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { sanitizeId } from "@/lib/api-validation";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";
import { rateLimiters } from "@/lib/middleware/rate-limit";

function announcedDate(note: InAppNotification): string {
  if (note.puzzleDate) return note.puzzleDate;
  // Reminders queued before the field was added encode the day in the upsert key.
  // Earlier, unkeyed notifications were sent on the UTC calendar.
  const key = typeof note._id === "string" ? /^ready\/(\d{4}-\d{2}-\d{2})\//.exec(note._id) : null;
  return key?.[1] ?? note.createdAt.toISOString().slice(0, 10);
}

/**
 * Get unread notifications for the authenticated user
 */
export async function GET(req: Request) {
  // Rate limit
  const rateLimitResult = await rateLimiters.api(req);
  if (rateLimitResult && !rateLimitResult.success) {
    return HttpResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": buildCacheControl({
            private: true,
          }),
        },
      }
    );
  }

  try {
    // Require authentication
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Use authenticated user's ID, ignore any userId param to prevent unauthorized access
    const userId = authUser.userId;

    // Yesterday's "Today's puzzle" is no longer news.
    const dayAgo = new Date(Date.now() - 86_400_000);
    const unread = await getCollection<InAppNotification>("inAppNotifications")
      .find({
        userId,
        read: false,
        $or: [{ type: { $ne: "puzzle_ready" } }, { createdAt: { $gte: dayAgo } }],
      })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();

    // Only a turn on the announced daily counts. Community uses archive:<id>,
    // and the reader's local puzzle date can differ from the server's UTC date.
    const ready = unread.find(({ type }) => type === "puzzle_ready");
    const played =
      ready &&
      (await getCollection<PuzzleAttempt>("puzzleAttempts").findOne(
        { userId, puzzleDate: announcedDate(ready) },
        { projection: { _id: 1 } }
      ));
    const notifications = unread.filter(
      (note) => note.type !== "puzzle_ready" || (note === ready && !played)
    );

    return HttpResponse.json(
      {
        success: true,
        notifications: notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          message: n.message,
          link: n.link,
          createdAt: n.createdAt,
        })),
        unreadCount: notifications.length,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("[Notifications] Get error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to get notifications",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}

/**
 * Mark notification as read (requires authentication)
 */
export async function PATCH(req: Request) {
  // Rate limit
  const rateLimitResult = await rateLimiters.api(req);
  if (rateLimitResult && !rateLimitResult.success) {
    return HttpResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": buildCacheControl({
            private: true,
          }),
        },
      }
    );
  }

  try {
    // Require authentication
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return HttpResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const { notificationId } = await req.json();

    if (!notificationId) {
      return HttpResponse.json(
        { success: false, error: "Notification ID is required" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Sanitize notification ID
    const sanitizedNotificationId = sanitizeId(notificationId);
    if (!sanitizedNotificationId) {
      return HttpResponse.json(
        { success: false, error: "Invalid notification ID" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const notificationsCollection = getCollection("inAppNotifications");

    // Use authenticated user's ID to ensure they can only mark their own notifications
    const result = await notificationsCollection.updateOne(
      {
        id: sanitizedNotificationId,
        userId: authUser.userId,
      },
      {
        $set: {
          read: true,
          readAt: new Date(),
        },
      }
    );

    if (result.matchedCount === 0) {
      return HttpResponse.json(
        { success: false, error: "Notification not found" },
        { status: 404, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    return HttpResponse.json(
      {
        success: true,
        message: "Notification marked as read",
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("[Notifications] Mark read error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to mark notification as read",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}

/**
 * Create a new in-app notification (internal use only - requires admin or system auth)
 * This endpoint is used by cron jobs and admin actions, not by regular users
 */
export async function POST(req: Request) {
  // Rate limit
  const rateLimitResult = await rateLimiters.api(req);
  if (rateLimitResult && !rateLimitResult.success) {
    return HttpResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: {
          "Cache-Control": buildCacheControl({
            private: true,
          }),
        },
      }
    );
  }

  try {
    // Check for internal/cron authentication or admin auth
    const cronSecret = req.headers.get("x-cron-secret");
    const isInternalCall = cronSecret === process.env.CRON_SECRET && process.env.CRON_SECRET;

    if (!isInternalCall) {
      // If not internal, require admin authentication
      const authUser = await getAuthenticatedUser(req);
      if (!authUser) {
        return HttpResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
        );
      }

      // Check if user is admin (would need to look up user record)
      // For now, block non-internal requests to this endpoint
      return HttpResponse.json(
        { success: false, error: "This endpoint is for internal use only" },
        { status: 403, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const { userId, type, title, message, link } = await req.json();

    if (!(userId && type && title && message)) {
      return HttpResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Sanitize inputs
    const sanitizedUserId = sanitizeId(userId);
    if (!sanitizedUserId) {
      return HttpResponse.json(
        { success: false, error: "Invalid user ID" },
        { status: 400, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    const notificationsCollection = getCollection<NewInAppNotification>("inAppNotifications");

    const notification: NewInAppNotification = {
      id: crypto.randomUUID(),
      userId: sanitizedUserId,
      type: type.slice(0, 50), // Limit type length
      title: title.slice(0, 200), // Limit title length
      message: message.slice(0, 1000), // Limit message length
      link: link?.slice(0, 500), // Limit link length
      read: false,
      createdAt: new Date(),
    };

    await notificationsCollection.insertOne(notification);

    return HttpResponse.json(
      {
        success: true,
        notificationId: notification.id,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("[Notifications] Create error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "Failed to create notification",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
