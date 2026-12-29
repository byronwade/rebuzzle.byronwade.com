import type { EmailSubscription, User, UserStats } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import type { EmailChoice } from "./email-preference";

export type EmailRecipient = {
  email: string;
  username?: string;
  userId?: string;
  /** When its reader last set this email up or changed it. */
  since?: Date;
};

const GUEST_ADDRESS = /@guest\.rebuzzle\.local$/i;

/** Guest accounts carry a made-up address that no mailbox can receive. */
export function isGuestAddress(email: string): boolean {
  return GUEST_ADDRESS.test(email.trim());
}

/** A signed-in player's subscriptions: saved to the account or sent to its address. */
export function ownSubscriptions(player: { userId: string; email: string }) {
  return {
    email: { $not: GUEST_ADDRESS },
    $or: [{ userId: player.userId }, { email: player.email.toLowerCase().trim() }],
  };
}

function preferenceFilter(choice: EmailChoice) {
  // Existing subscriptions were offered one daily puzzle email.
  return choice === "daily"
    ? { $or: [{ emailPreference: "daily" as const }, { emailPreference: { $exists: false } }] }
    : { emailPreference: choice };
}

export async function getActiveEmailRecipients(
  choice: EmailChoice = "daily"
): Promise<EmailRecipient[]> {
  const subscriptions = await getCollection<EmailSubscription>("emailSubscriptions")
    .find(
      { enabled: true, ...preferenceFilter(choice) },
      { projection: { _id: 0, email: 1, userId: 1, createdAt: 1, updatedAt: 1 } }
    )
    .toArray();
  const userIds = Array.from(
    new Set(subscriptions.flatMap(({ userId }) => (userId ? [userId] : [])))
  );
  const names = new Map<string, string>();
  for (let i = 0; i < userIds.length; i += 500) {
    const users = await getCollection<User>("users")
      .find(
        { id: { $in: userIds.slice(i, i + 500) } },
        { projection: { _id: 0, id: 1, username: 1 } }
      )
      .toArray();
    for (const user of users) names.set(user.id, user.username);
  }
  const unique = new Map<string, EmailRecipient>();
  for (const { email: saved, userId, createdAt, updatedAt } of subscriptions) {
    const email = typeof saved === "string" ? saved.toLowerCase().trim() : "";
    if (!email || isGuestAddress(email) || unique.has(email)) continue;
    unique.set(email, {
      email,
      userId,
      username: userId ? names.get(userId) : undefined,
      since: updatedAt ?? createdAt,
    });
  }
  return Array.from(unique.values());
}

/** Claim before contacting the provider. Retries and overlapping crons cannot send
 * a second scheduled email, even if the subscription type changes during the day. */
export async function claimEmail(email: string, choice: EmailChoice, now: Date, slug?: string) {
  const day = now.toISOString().slice(0, 10);
  const recap = slug ? { lastRecapSlug: slug } : {};
  const result = await getCollection<EmailSubscription>("emailSubscriptions").updateOne(
    {
      email,
      enabled: true,
      ...preferenceFilter(choice),
      lastNotificationDay: { $ne: day },
      ...(slug ? { lastRecapSlug: { $ne: slug } } : {}),
    },
    { $set: { lastNotificationDay: day, ...recap } }
  );
  return result.modifiedCount === 1;
}

/** Members who finished a daily in the past week. Nobody else is around to see an
 * inbox note, and whoever comes back lands on today's puzzle anyway. */
export async function getInAppPuzzleRecipientIds(now: Date): Promise<string[]> {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const recent = await getCollection<UserStats>("userStats")
    .find({ lastPlayDate: { $gte: weekAgo } }, { projection: { _id: 0, userId: 1 } })
    .toArray();
  const members = new Set<string>();
  for (let i = 0; i < recent.length; i += 500) {
    const users = await getCollection<User>("users")
      .find(
        {
          id: { $in: recent.slice(i, i + 500).map(({ userId }) => userId) },
          isGuest: { $ne: true },
        },
        { projection: { _id: 0, id: 1 } }
      )
      .toArray();
    for (const { id } of users) members.add(id);
  }
  return Array.from(members);
}
