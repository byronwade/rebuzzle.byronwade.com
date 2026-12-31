import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { runScheduled } from "@/server/scheduled";

const server = createServerEntry({ fetch: createStartHandler(defaultStreamHandler) });
export default {
  ...server,
  async scheduled(event: { cron: string; scheduledTime: number }) {
    if (process.env.REBUZZLE_CRON_ENABLED !== "true") return;
    await runScheduled(
      event.cron,
      process.env.CRON_SECRET,
      async (request) => server.fetch(request),
      process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL,
      event.scheduledTime
    );
  },
};
