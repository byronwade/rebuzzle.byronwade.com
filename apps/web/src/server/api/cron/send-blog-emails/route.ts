import type { BlogPost } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { authorizeCron } from "@/lib/cron/auth";
import { getAppUrl } from "@/lib/env";
import { HttpResponse } from "@/lib/http/response";
import { deliverEmails, logDeliveryFailure } from "@/lib/notifications/deliver";
import { sendBlogPostEmail } from "@/lib/notifications/email-service";
import { getActiveEmailRecipients } from "@/lib/notifications/subscribers";
import { fetchBlogPosts } from "@/server/actions/blogActions";

const headers = { "Cache-Control": "private, no-store" };
const RESEND_GUARD_MS = 20 * 60 * 60 * 1000;

/**
 * Morning email for readers who chose "Yesterday's solution".
 * Sends the newest Eve archive post, once per reader.
 */
async function sendRecap(now: Date) {
  const post = (await fetchBlogPosts())[0];
  if (!post) {
    return HttpResponse.json({ success: false, error: "No blog post found to send" }, { headers });
  }

  const deliveries = getCollection<{ slug: string; sentAt: Date }>("blogEmailDeliveries");
  const delivery = await deliveries.findOne({ slug: post.slug });
  if (delivery?.sentAt && now.getTime() - new Date(delivery.sentAt).getTime() < RESEND_GUARD_MS) {
    return HttpResponse.json(
      {
        success: true,
        skipped: "already_emailed_recently",
        postId: post.slug,
        slug: post.slug,
      },
      { headers }
    );
  }

  const postUrl = new URL(`/blog/${post.slug}`, getAppUrl()).href;
  const emails = await deliverEmails(await getActiveEmailRecipients("recap"), {
    choice: "recap",
    now,
    slug: post.slug,
    send: ({ email, username }) =>
      sendBlogPostEmail(email, {
        username,
        postTitle: post.title,
        postExcerpt: post.excerpt || "Yesterday's puzzle write-up is live.",
        postUrl,
        authorName: "Eve",
      }),
  });

  await deliveries.updateOne(
    { slug: post.slug },
    { $set: { slug: post.slug, sentAt: now } },
    { upsert: true }
  );
  await getCollection<BlogPost>("blogPosts").updateOne(
    { slug: post.slug },
    { $set: { lastEmailedAt: now, updatedAt: now } }
  );

  return HttpResponse.json(
    { success: true, postId: post.slug, slug: post.slug, results: { emails } },
    { headers }
  );
}

export async function GET(request: Request) {
  const auth = authorizeCron(request);
  if (!auth.ok) return auth.response;
  try {
    return await sendRecap(new Date());
  } catch (error) {
    logDeliveryFailure("recap email", error);
    return HttpResponse.json(
      { success: false, error: "Recap delivery unavailable." },
      { status: 503, headers }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
