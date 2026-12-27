/**
 * User Profile API
 *
 * Provides user profile information including skill level and preferences
 */

import { getAdaptiveDifficulty } from "@/ai/services/recommendations";
import { buildUserPuzzleProfile } from "@/ai/services/user-profiler";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    const includeDifficulty = searchParams.get("includeDifficulty") === "true";

    if (!userId) {
      return HttpResponse.json(
        { error: "userId is required" },
        {
          status: 400,
          headers: {
            "Cache-Control": buildCacheControl({
              private: true,
            }),
          },
        }
      );
    }

    // Security: Verify the authenticated user matches the requested userId
    const authUser = await getAuthenticatedUser(request);
    if (!authUser || authUser.userId !== userId) {
      return HttpResponse.json(
        { error: "Unauthorized" },
        {
          status: 401,
          headers: {
            "Cache-Control": buildCacheControl({
              private: true,
            }),
          },
        }
      );
    }

    const profile = await buildUserPuzzleProfile(userId);

    const response: Record<string, unknown> = {
      success: true,
      profile,
    };

    // Include adaptive difficulty if requested
    if (includeDifficulty) {
      const difficulty = await getAdaptiveDifficulty(userId);
      response.adaptiveDifficulty = difficulty;
    }

    return HttpResponse.json(response, {
      headers: { "Cache-Control": buildCacheControl({ private: true }) },
    });
  } catch (error) {
    console.error("[User Profile API] Error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to get user profile",
      },
      { status: 500, headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
