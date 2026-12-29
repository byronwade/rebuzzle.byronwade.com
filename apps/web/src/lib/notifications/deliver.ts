import type { EmailChoice } from "./email-preference";
import { claimEmail, type EmailRecipient } from "./subscribers";

const GROUP_SIZE = 5;
const GROUP_PAUSE_MS = 1000;

/** Provider and database messages can quote an address, so only the kind of
 * failure is logged. */
export function logDeliveryFailure(job: string, error: unknown) {
  console.error(`[Notifications] ${job} failed:`, error instanceof Error ? error.name : "unknown");
}

interface Delivery {
  choice: EmailChoice;
  now: Date;
  /** Recap posts go to each reader once, however many mornings they stay newest. */
  slug?: string;
  skip?: (recipient: EmailRecipient) => boolean;
  send: (recipient: EmailRecipient) => Promise<{ success: boolean }>;
}

/** Sends in small groups to stay inside the provider's rate limit. Each message
 * is claimed first, and only totals leave this function: no address is logged. */
export async function deliverEmails(
  recipients: EmailRecipient[],
  { choice, now, slug, skip, send }: Delivery
) {
  const totals = { sent: 0, failed: 0, skipped: 0 };
  for (let i = 0; i < recipients.length; i += GROUP_SIZE) {
    await Promise.all(
      recipients.slice(i, i + GROUP_SIZE).map(async (recipient) => {
        try {
          if (skip?.(recipient) || !(await claimEmail(recipient.email, choice, now, slug))) {
            totals.skipped++;
            return;
          }
          if ((await send(recipient)).success) totals.sent++;
          else totals.failed++;
        } catch {
          totals.failed++;
        }
      })
    );
    if (i + GROUP_SIZE < recipients.length) {
      await new Promise((resolve) => setTimeout(resolve, GROUP_PAUSE_MS));
    }
  }
  return totals;
}
