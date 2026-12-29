import { nativeGrowthEventOps } from "@/db/analytics-ops";
import { dailyReturnReport, getTechniqueSummary } from "@/db/daily-insights";
import { verifyAdminAccess } from "@/lib/admin-auth";
import { HttpResponse } from "@/lib/http/response";

const noStore = { "Cache-Control": "private, no-store" };

/** GET /api/admin/native-funnel — aggregate-only native daily funnel summary. */
export async function GET(request: Request) {
  try {
    const admin = await verifyAdminAccess(request);
    if (!admin) {
      return HttpResponse.json(
        { error: "Admin access required" },
        { status: 401, headers: noStore }
      );
    }

    const end = new Date();
    const start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [summary, dailyPuzzleQuality, dailyReturns] = await Promise.all([
      nativeGrowthEventOps.getSummary(start, end),
      nativeGrowthEventOps.getDailyPuzzleQuality(start, end),
      dailyReturnReport(end),
    ]);
    const techniques = await getTechniqueSummary(dailyPuzzleQuality, end);
    return HttpResponse.json(
      {
        period: { start: start.toISOString(), end: end.toISOString() },
        summary: { ...summary, dailyPuzzleQuality, dailyReturns, techniques },
      },
      { headers: noStore }
    );
  } catch (error) {
    console.error("Native funnel API error:", error);
    return HttpResponse.json(
      { error: "Native funnel analytics are temporarily unavailable." },
      { status: 503, headers: noStore }
    );
  }
}
