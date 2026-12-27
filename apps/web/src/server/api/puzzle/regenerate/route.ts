import { hasPuzzleType, listPuzzleTypes } from "@/ai/config/puzzle-types";
import { verifyAdminAccess } from "@/lib/admin-auth";
import { HttpResponse } from "@/lib/http/response";
import { regenerateTodaysPuzzle } from "@/server/actions/regeneratePuzzleActions";

/**
 * Admin-only: regenerate today's puzzle.
 */
export async function GET(request: Request) {
  try {
    const admin = await verifyAdminAccess(request);
    if (!admin) {
      return HttpResponse.json({ success: false, error: "Admin access required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const listTypes = searchParams.get("list") === "true";
    const puzzleType = searchParams.get("type");

    if (listTypes) {
      return HttpResponse.json({
        success: true,
        availableTypes: listPuzzleTypes(),
        defaultType: process.env.DEFAULT_PUZZLE_TYPE || "rebus",
      });
    }

    if (puzzleType && !hasPuzzleType(puzzleType)) {
      return HttpResponse.json(
        {
          success: false,
          error: `Invalid puzzle type: "${puzzleType}"`,
          availableTypes: listPuzzleTypes(),
        },
        { status: 400 }
      );
    }

    const result = await regenerateTodaysPuzzle(puzzleType || undefined);

    if (!result.success) {
      return HttpResponse.json({ success: false, error: result.message }, { status: 500 });
    }

    return HttpResponse.json({
      success: true,
      message: result.message,
      candidate: result.candidate,
    });
  } catch (error) {
    console.error("Error regenerating puzzle:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
