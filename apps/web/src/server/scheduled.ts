export const CRON_ROUTES: Record<string, string[]> = {
  "0 0 * * *": ["/api/cron/generate-puzzles"],
  "0 2 * * *": ["/api/cron/reconcile-journey-progress"],
  "0 8 * * *": ["/api/cron/send-blog-emails"],
  "0 16 * * *": ["/api/cron/send-notifications"],
  "0 20 * * *": ["/api/cron/generate-blog", "/api/cron/streak-reminder"],
};
export async function runScheduled(
  cron: string,
  secret: string | undefined,
  dispatch: (request: Request) => Promise<Response>,
  origin = "https://rebuzzle.byronwade.com"
) {
  if (!secret) throw new Error("CRON_SECRET is required for scheduled jobs");
  const paths = CRON_ROUTES[cron];
  if (!paths) throw new Error("Unknown cron schedule");
  for (const path of paths) {
    const response = await dispatch(
      new Request(new URL(path, origin), { headers: { Authorization: `Bearer ${secret}` } })
    );
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`Scheduled job ${path} returned ${response.status}`);
  }
}
