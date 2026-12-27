/**
 * Database Indexes Admin API
 *
 * Endpoints for managing database indexes.
 * Requires admin authentication.
 */

import { dropAllCustomIndexes, listAllIndexes, setupDatabaseIndexes } from "@/db/indexes";
import { userOps } from "@/db/operations";
import { issuedBeforePasswordChange } from "@/lib/auth/session-revocation";
import type { HttpRequest } from "@/lib/http/response";
import { HttpResponse } from "@/lib/http/response";
import { verifyToken } from "@/lib/jwt";

const PRIVATE_NO_STORE = { "Cache-Control": "private, no-store" } as const;
/**
 * Verify admin authentication
 */
async function verifyAdmin(request: HttpRequest): Promise<{ isAdmin: boolean; error?: string }> {
  try {
    const authHeader = request.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return { isAdmin: false, error: "Missing authorization header" };
    }

    const token = authHeader.slice(7);
    const payload = await verifyToken(token);

    if (!payload) {
      return { isAdmin: false, error: "Invalid token" };
    }

    const user = await userOps.findById(payload.userId);
    if (user && issuedBeforePasswordChange(user, payload.iat)) {
      return { isAdmin: false, error: "Session expired" };
    }
    if (!user?.isAdmin) {
      return { isAdmin: false, error: "Admin access required" };
    }

    return { isAdmin: true };
  } catch {
    return { isAdmin: false, error: "Authentication failed" };
  }
}

/**
 * GET /api/admin/db/indexes
 *
 * List all database indexes
 */
export async function GET(request: HttpRequest) {
  const auth = await verifyAdmin(request);
  if (!auth.isAdmin) {
    return HttpResponse.json({ error: auth.error }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  try {
    const indexes = await listAllIndexes();

    // Convert Map to serializable object
    const indexesObject: Record<string, Array<{ name: string; key: Record<string, number> }>> = {};
    for (const [collection, collIndexes] of indexes) {
      indexesObject[collection] = collIndexes;
    }

    return HttpResponse.json(
      {
        success: true,
        indexes: indexesObject,
        totalCollections: indexes.size,
      },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (error) {
    console.error("[Admin API] Error listing indexes:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to list indexes",
      },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

/**
 * POST /api/admin/db/indexes
 *
 * Create all database indexes
 */
export async function POST(request: HttpRequest) {
  const auth = await verifyAdmin(request);
  if (!auth.isAdmin) {
    return HttpResponse.json({ error: auth.error }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  try {
    const result = await setupDatabaseIndexes();

    return HttpResponse.json(
      {
        success: result.success,
        message: result.success
          ? `Successfully created ${result.totalCreated} indexes (${result.totalSkipped} already present)`
          : `Created ${result.totalCreated} indexes with ${result.totalErrors} errors`,
        results: result.results,
        totalCreated: result.totalCreated,
        totalSkipped: result.totalSkipped,
        totalErrors: result.totalErrors,
      },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (error) {
    console.error("[Admin API] Error creating indexes:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to create indexes",
      },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

/**
 * DELETE /api/admin/db/indexes
 *
 * Drop all custom indexes (WARNING: can cause performance issues)
 */
export async function DELETE(request: HttpRequest) {
  const auth = await verifyAdmin(request);
  if (!auth.isAdmin) {
    return HttpResponse.json({ error: auth.error }, { status: 401, headers: PRIVATE_NO_STORE });
  }

  // Require confirmation parameter to prevent accidental deletion
  const { searchParams } = new URL(request.url);
  const confirm = searchParams.get("confirm");

  if (confirm !== "true") {
    return HttpResponse.json(
      {
        success: false,
        error: "Add ?confirm=true to confirm index deletion. This can cause performance issues.",
      },
      { status: 400, headers: PRIVATE_NO_STORE }
    );
  }

  try {
    const result = await dropAllCustomIndexes();

    return HttpResponse.json(
      {
        success: result.success,
        message: result.success
          ? `Successfully dropped ${result.dropped} indexes`
          : `Dropped ${result.dropped} indexes with ${result.failures.length} errors`,
        dropped: result.dropped,
        failures: result.failures,
      },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (error) {
    console.error("[Admin API] Error dropping indexes:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to drop indexes",
      },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
