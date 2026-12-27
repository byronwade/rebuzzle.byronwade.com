import { analyticsQueries } from "@/db/analytics-ops";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

/**
 * GET /api/analytics/retention
 * Get user retention rates
 */
export async function GET() {
  try {
    const retention = await analyticsQueries.getUserRetention();

    return HttpResponse.json(
      {
        success: true,
        retention: {
          day1: Math.round(retention.day1 * 100) / 100,
          day7: Math.round(retention.day7 * 100) / 100,
          day30: Math.round(retention.day30 * 100) / 100,
        },
      },
      {
        headers: {
          "Cache-Control": buildCacheControl({
            public: true,
            maxAge: 60,
            sMaxAge: 120,
            staleWhileRevalidate: 300,
          }),
        },
      }
    );
  } catch (error) {
    console.error("Error fetching retention:", error);
    return HttpResponse.json(
      { error: "Failed to fetch retention data" },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
