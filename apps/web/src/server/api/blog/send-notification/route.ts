import type { BlogPost } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { userOps } from "@/db/operations";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { authorizeCron } from "@/lib/cron/auth";
import { getAppUrl } from "@/lib/env";
import { HttpResponse } from "@/lib/http/response";
import { deliverEmails, logDeliveryFailure } from "@/lib/notifications/deliver";
import { sendBlogPostEmail } from "@/lib/notifications/email-service";
import { getActiveEmailRecipients } from "@/lib/notifications/subscribers";

async function mayAnnounce(request: Request): Promise<boolean> {
  if (authorizeCron(request).ok) return true;
  const authUser = await getAuthenticatedUser(request);
  if (!authUser) return false;
  return Boolean((await userOps.findById(authUser.userId))?.isAdmin);
}

/**
 * POST /api/blog/send-notification
 * Announces one post to readers who chose the recap email. Cron or admin only.
 * A reader who already had this post, or any email today, is skipped.
 */
export async function POST(request: Request) {
  try {
    if (!(await mayAnnounce(request))) {
      return HttpResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { postId } = await request.json();
    if (typeof postId !== "string" || !postId) {
      return HttpResponse.json({ error: "Post ID is required" }, { status: 400 });
    }

    const posts = getCollection<BlogPost>("blogPosts");
    const post = await posts.findOne({ id: postId });
    if (!post) return HttpResponse.json({ error: "Blog post not found" }, { status: 404 });

    const now = new Date();
    const postUrl = new URL(`/blog/${post.slug}`, getAppUrl()).href;
    const byEve = post.authorId === "eve-ai" || post.authorId === "ai-system";
    const results = await deliverEmails(await getActiveEmailRecipients("recap"), {
      choice: "recap",
      now,
      slug: post.slug,
      send: ({ email, username }) =>
        sendBlogPostEmail(email, {
          username,
          postTitle: post.title,
          postExcerpt: post.excerpt || "",
          postUrl,
          authorName: byEve ? "Eve" : undefined,
        }),
    });

    await posts.updateOne({ id: post.id }, { $set: { lastEmailedAt: now, updatedAt: now } });
    return HttpResponse.json({ success: true, results });
  } catch (error) {
    logDeliveryFailure("post announcement", error);
    return HttpResponse.json(
      { success: false, error: "Blog post delivery unavailable." },
      { status: 503 }
    );
  }
}
