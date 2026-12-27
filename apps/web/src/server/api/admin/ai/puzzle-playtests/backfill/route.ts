import { puzzlePlaytestBackfillService } from "@/ai/puzzle-agent/review/puzzle-playtest-backfill-server";
import { verifyAdminAccess } from "@/lib/admin-auth";
import { authorizeCron } from "@/lib/cron/auth";
import { HttpResponse } from "@/lib/http/response";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function POST(request: Request) {
  try {
    const cronAuthorization = authorizeCron(request);
    const admin = cronAuthorization.ok ? null : await verifyAdminAccess(request);
    if (!(cronAuthorization.ok || admin)) {
      return HttpResponse.json({ error: "Admin or machine access required" }, { status: 401 });
    }
    const body: unknown = await request.json();
    if (!isRecord(body)) {
      return HttpResponse.json(
        { success: false, error: "Invalid backfill request" },
        { status: 400 }
      );
    }
    const report = await puzzlePlaytestBackfillService.run({
      // Fail safe: only an explicit false mutates the queue.
      dryRun: body.dryRun !== false,
      limit: typeof body.limit === "number" ? body.limit : undefined,
    });
    return HttpResponse.json({ success: true, report }, { headers: PRIVATE_NO_STORE });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to backfill puzzle playtests";
    return HttpResponse.json({ success: false, error: message }, { status: 500 });
  }
}
