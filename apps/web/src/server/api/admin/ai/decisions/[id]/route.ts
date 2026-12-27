import { aiDecisionOps } from "@/db/ai-operations";
import { verifyAdminAccess } from "@/lib/admin-auth";
import { HttpResponse } from "@/lib/http/response";

/**
 * GET /api/admin/ai/decisions/[id]
 * Get a single AI decision with full details
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminAccess(request);
    if (!admin) {
      return HttpResponse.json({ error: "Admin access required" }, { status: 401 });
    }

    const { id } = await params;
    const decision = await aiDecisionOps.findById(id);

    if (!decision) {
      return HttpResponse.json({ error: "Decision not found" }, { status: 404 });
    }

    // If this decision is part of an operation, get related decisions
    let relatedDecisions = null;
    if (decision.operationId) {
      const allInOperation = await aiDecisionOps.findByOperationId(decision.operationId);
      if (allInOperation.length > 1) {
        relatedDecisions = allInOperation.flatMap((d) =>
          d.id !== id
            ? [
                {
                  id: d.id,
                  decisionType: d.decisionType,
                  timestamp: d.timestamp,
                  success: d.output.success,
                  durationMs: d.durationMs,
                },
              ]
            : []
        );
      }
    }

    return HttpResponse.json(
      {
        decision,
        relatedDecisions,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("AI Decision detail API error:", error);
    return HttpResponse.json({ error: "Failed to fetch AI decision" }, { status: 500 });
  }
}
