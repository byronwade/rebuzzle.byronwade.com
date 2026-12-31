import type { EmailSubscription } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { ownSubscriptions } from "@/lib/notifications/subscribers";
import { unsubscribeRecipient } from "@/lib/notifications/unsubscribe-token";

const linkHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

function singleToken(fields: URLSearchParams | FormData) {
  const tokens = fields.getAll("token");
  if (fields.has("email") || fields.has("userId") || tokens.length !== 1) return "";
  return typeof tokens[0] === "string" ? tokens[0] : "";
}

/** The button in a mail app (RFC 8058), or the one on our own unsubscribe page. */
async function postFromLink(req: Request) {
  const page = (query: string) =>
    new Response(null, {
      status: 303,
      headers: { ...linkHeaders, Location: `/unsubscribe?${query}` },
    });
  const mail = (status: number) =>
    HttpResponse.json({ success: status === 200 }, { status, headers: linkHeaders });
  const form = await req.formData().catch(() => null);
  if (!form) return mail(400);
  const query = new URL(req.url).searchParams;
  const fromMailApp = form.has("List-Unsubscribe");
  const invalid = () => (fromMailApp ? mail(400) : page("error=invalid-link"));
  // The mail app posts a fixed command to the URL in the header. The website
  // posts a hidden field to a clean URL. Never accept a second recipient.
  if (fromMailApp) {
    if (form.get("List-Unsubscribe") !== "One-Click" || Array.from(form.keys()).length !== 1) {
      return invalid();
    }
  } else if (query.size) return invalid();
  try {
    const email = await unsubscribeRecipient(singleToken(fromMailApp ? query : form));
    if (!email) return invalid();
    await getCollection<EmailSubscription>("emailSubscriptions").updateOne(
      { email },
      { $set: { enabled: false, updatedAt: new Date() } }
    );
    return fromMailApp ? mail(200) : page("success=true");
  } catch (error) {
    console.error("[Notifications] Unsubscribe error:", error instanceof Error ? error.name : "");
    return fromMailApp ? mail(500) : page("error=server-error");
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
 * Changes nothing. Mail scanners open this address too, so it leads to the page that asks first.
 */
export function GET(req: Request) {
  const token = singleToken(new URL(req.url).searchParams);
  const page = new URL("/unsubscribe", req.url);
  if (token && token.length <= 2048) page.searchParams.set("token", token);
  else page.searchParams.set("error", "invalid-link");
  return new Response(null, { status: 307, headers: { ...linkHeaders, Location: page.href } });
}
