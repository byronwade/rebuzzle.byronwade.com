import type { InAppNotification, User } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { verifyAdminAccess } from "@/lib/admin-auth";
import { HttpResponse } from "@/lib/http/response";

const headers = { "Cache-Control": "private, no-store" };

/** A single inbox message. This endpoint never enables or sends a browser push. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if ((origin && origin !== new URL(req.url).origin) || !(await verifyAdminAccess(req))) {
    return HttpResponse.json(
      { success: false, error: "Admin access required" },
      { status: 403, headers }
    );
  }
  try {
    const input = await req.json().catch(() => null);
    const { title, body, userId } = input ?? {};
    if (
      typeof userId !== "string" ||
      !userId.trim() ||
      userId.length > 128 ||
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 100 ||
      typeof body !== "string" ||
      !body.trim() ||
      body.length > 500
    ) {
      return HttpResponse.json(
        { success: false, error: "Provide a player, title and message." },
        { status: 400, headers }
      );
    }
    const player = await getCollection<User>("users").findOne(
      { id: userId, isGuest: { $ne: true } },
      { projection: { _id: 1 } }
    );
    if (!player)
      return HttpResponse.json(
        { success: false, error: "No inbox found." },
        { status: 404, headers }
      );
    const id = crypto.randomUUID();
    const saved = await getCollection<InAppNotification>("inAppNotifications").insertOne({
      _id: id,
      id,
      userId,
      type: "general",
      title: title.trim(),
      message: body.trim(),
      read: false,
      createdAt: new Date(),
    });
    if (!saved.acknowledged) throw new Error("Inbox write failed");
    return HttpResponse.json(
      { success: true, message: "Added to the player’s inbox." },
      { headers }
    );
  } catch {
    return HttpResponse.json(
      { success: false, error: "Inbox delivery failed." },
      { status: 503, headers }
    );
  }
}

export function OPTIONS() {
  return new HttpResponse(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
}
