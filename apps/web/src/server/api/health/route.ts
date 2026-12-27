import { workersAiBindingHealthy } from "@/ai/workers-ai";
import { checkDatabaseHealth } from "@/db/mongodb";
import { validateEnv } from "@/lib/env";
import { HttpResponse } from "@/lib/http/response";

/**
 * Health Check Endpoint
 *
 * Returns the health status of the application and its dependencies
 * Used by monitoring services and load balancers
 */
export async function GET() {
  const startTime = Date.now();
  const checks: Record<
    string,
    { status: "healthy" | "unhealthy"; latency?: number; error?: string }
  > = {};

  // Check environment variables
  try {
    const envValidation = validateEnv();
    const envIssues = envValidation.errors;
    checks.environment = {
      status: envValidation.valid ? "healthy" : "unhealthy",
      error: envIssues.length > 0 ? envIssues.join(", ") : undefined,
    };
  } catch (error) {
    checks.environment = {
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }

  // Check database connection
  try {
    const dbHealth = await checkDatabaseHealth();
    checks.database = {
      status: dbHealth.healthy ? "healthy" : "unhealthy",
      latency: dbHealth.latency,
      error: dbHealth.error,
    };
  } catch (error) {
    checks.database = {
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }

  // Check Cloudflare Workers AI binding (`env.AI`)
  try {
    const aiHealthy = workersAiBindingHealthy();
    checks.ai = {
      status: aiHealthy ? "healthy" : "unhealthy",
      error: aiHealthy
        ? undefined
        : "Workers AI binding (env.AI) is not available on this runtime",
    };
  } catch (error) {
    checks.ai = {
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }

  // Determine overall health
  const allHealthy = Object.values(checks).every((check) => check.status === "healthy");
  const overallStatus = allHealthy ? "healthy" : "unhealthy";
  const statusCode = allHealthy ? 200 : 503;

  const responseTime = Date.now() - startTime;

  return HttpResponse.json(
    {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      responseTime,
      checks,
      version: process.env.npm_package_version || "unknown",
      environment: process.env.NODE_ENV || "unknown",
    },
    {
      status: statusCode,
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "X-Health-Check": "true",
      },
    }
  );
}
