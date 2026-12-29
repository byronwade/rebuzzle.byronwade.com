import { emailChoices } from "@/lib/notifications/email-preference";

/** Browser reminders run hourly to follow each player's own clock. The daily
 * email shares that trigger but keeps the one hour readers were told. */
const DAILY_EMAIL = "/api/cron/send-notifications";

export const CRON_ROUTES: Record<string, string[]> = {
  "0 * * * *": [DAILY_EMAIL, `${DAILY_EMAIL}?channel=browser`],
  "0 0 * * *": ["/api/cron/generate-puzzles"],
  "0 2 * * *": ["/api/cron/reconcile-journey-progress"],
  "0 8 * * *": ["/api/cron/send-blog-emails"],
  "0 20 * * *": ["/api/cron/generate-blog", "/api/cron/streak-reminder"],
};
export async function runScheduled(
  cron: string,
  secret: string | undefined,
  dispatch: (request: Request) => Promise<Response>,
  origin = "https://rebuzzle.byronwade.com",
  scheduledTime = Date.now()
) {
  if (!secret) throw new Error("CRON_SECRET is required for scheduled jobs");
  const paths = CRON_ROUTES[cron];
  if (!paths) throw new Error("Unknown cron schedule");
  const hour = new Date(scheduledTime).getUTCHours();
  let failure: unknown;
  for (const path of paths) {
    if (path === DAILY_EMAIL && hour !== emailChoices.daily.hourUtc) continue;
    try {
      const response = await dispatch(
        new Request(new URL(path, origin), { headers: { Authorization: `Bearer ${secret}` } })
      );
      await response.arrayBuffer();
      if (!response.ok) throw new Error(`Scheduled job ${path} returned ${response.status}`);
    } catch (error) {
      // Report the first failure, but let the other job in this slot run.
      failure ??= error;
    }
  }
  if (failure) throw failure;
}
