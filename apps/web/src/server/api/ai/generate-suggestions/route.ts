/**
 * AI Suggestions Generation API — retired for client play.
 *
 * Autocomplete against the answer is an oracle. Daily play uses
 * precomputed hints and /api/puzzles/guess for scoring.
 */

import { HttpResponse } from "@/lib/http/response";

export async function POST() {
  return HttpResponse.json(
    {
      success: false,
      error: "Deprecated. Use puzzle hints and /api/puzzles/guess",
    },
    { status: 410 }
  );
}

export async function GET() {
  return HttpResponse.json({
    endpoint: {
      POST: {
        status: "gone",
        use: "puzzle.hints + POST /api/puzzles/guess",
      },
    },
  });
}
