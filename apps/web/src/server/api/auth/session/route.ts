import { db } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { buildCacheControl } from "@/lib/http/cache-headers";
import { HttpResponse } from "@/lib/http/response";

export async function GET(request: Request) {
  try {
    // Get authenticated user from JWT token in cookie
    const authUser = await getAuthenticatedUser(request);

    if (!authUser) {
      return HttpResponse.json(
        {
          user: null,
          authenticated: false,
        },
        { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    // Verify user still exists in database and get full user data
    const user = await db.userOps.findById(authUser.userId);

    if (!user) {
      return HttpResponse.json(
        {
          user: null,
          authenticated: false,
        },
        { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
      );
    }

    return HttpResponse.json(
      {
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          isGuest: user.isGuest ?? authUser.isGuestToken,
          createdAt: user.createdAt,
          lastLogin: user.lastLogin,
        },
        authenticated: true,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  } catch (error) {
    console.error("Session check failed:", error);
    return HttpResponse.json(
      {
        user: null,
        authenticated: false,
      },
      { headers: { "Cache-Control": buildCacheControl({ private: true }) } }
    );
  }
}
