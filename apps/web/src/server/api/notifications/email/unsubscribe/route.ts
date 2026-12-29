import type { EmailSubscription } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { ownSubscriptions } from "@/lib/notifications/subscribers";

/** Emails name the subscription in the link. Every answer is the same, so none reveals who subscribes. */
async function turnOffByLink(url: URL): Promise<boolean> {
  const email = url.searchParams.get("email");
  const userId = url.searchParams.get("userId");
  if (!(email || userId)) return false;
  // One identifier at a time, so a link never reaches more than one subscription.
  const query = userId ? { userId } : { email: (email as string).toLowerCase().trim() };
  await getCollection<EmailSubscription>("emailSubscriptions").updateOne(query, {
    $set: { enabled: false, updatedAt: new Date() },
  });
  return true;
}

/** The button in a mail app (RFC 8058), or the one on our own unsubscribe page. */
async function postFromLink(req: Request) {
  const page = (query: string) =>
    new Response(null, { status: 303, headers: { Location: `/unsubscribe?${query}` } });
  let fromMailApp = false;
  try {
    fromMailApp = (await req.formData()).has("List-Unsubscribe");
    const found = await turnOffByLink(new URL(req.url));
    // Mail apps don't follow redirects after a POST.
    if (fromMailApp) return HttpResponse.json({ success: found }, { status: found ? 200 : 400 });
    return page(found ? "success=true" : "error=missing-params");
  } catch (error) {
    console.error("[Notifications] Unsubscribe error:", error instanceof Error ? error.name : "");
    if (fromMailApp) return HttpResponse.json({ success: false }, { status: 500 });
    return page("error=server-error");
  }
}

/**
 * POST /api/notifications/email/unsubscribe
 * JSON: turn off every subscription of the signed-in player.
 * Form: turn off the one the link names, without a session.
 */
export async function POST(req: Request) {
  const type = req.headers.get("content-type") ?? "";
  if (/^(application\/x-www-form-urlencoded|multipart\/form-data)/.test(type)) {
    return postFromLink(req);
  }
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

    // Off means off: this covers a subscription saved to the account and one
    // made earlier with the same address while signed out.
    const result = await getCollection<EmailSubscription>("emailSubscriptions").updateMany(
      ownSubscriptions(authUser),
      { $set: { enabled: false, updatedAt: new Date() } }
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
 * Turns off the subscription the link names. Emails link to the page instead, because mail
 * scanners open links.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const wantsJson =
      url.searchParams.get("format") === "json" ||
      (req.headers.get("accept") || "").includes("application/json");

    if (!(await turnOffByLink(url))) {
      if (wantsJson) {
        return HttpResponse.json(
          { success: false, error: "Email or user ID is required" },
          { status: 400 }
        );
      }
      return HttpResponse.redirect(new URL("/unsubscribe?error=missing-params", req.url));
    }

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
