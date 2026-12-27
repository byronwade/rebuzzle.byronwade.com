import { db } from "@/db";
import { analyticsEventOps, userSessionOps } from "@/db/analytics-ops";
import { verifyUserCredentials } from "@/lib/auth";
import { setAuthCookie } from "@/lib/cookies";
import { HttpResponse } from "@/lib/http/response";
import { signToken } from "@/lib/jwt";
import { rateLimiters } from "@/lib/middleware/rate-limit";

export async function POST(request: Request) {
  // Apply rate limiting
  const rateLimitResult = await rateLimiters.auth(request);
  if (!rateLimitResult?.success) {
    return HttpResponse.json(
      {
        error: "Too many requests. Please try again later.",
        retryAfter: rateLimitResult?.retryAfter,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimitResult?.retryAfter || 60),
          "X-RateLimit-Limit": String(rateLimitResult?.limit || 10),
          "X-RateLimit-Remaining": String(rateLimitResult?.remaining || 0),
          "X-RateLimit-Reset": String(rateLimitResult?.reset || Date.now()),
        },
      }
    );
  }
  try {
    const body = (await request.json()) as { email?: unknown; password?: unknown };
    // Trim only: findByEmail tries the exact address first, then any casing.
    // Lowercasing here would lock out older accounts whose emails differ
    // from another account only by case.
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!(email && password)) {
      return HttpResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    // Verify user credentials
    const { user, valid } = await verifyUserCredentials(email, password);

    if (!(valid && user)) {
      return HttpResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    // Update last login
    await db.userOps.updateLastLogin(user.id);

    // Track login and check if returning user
    try {
      const eventId = `event_${Date.now()}_${Math.random().toString(36).substring(7)}`;

      // Check if user has logged in before (returning user)
      const previousSessions = await userSessionOps.findByUserId(user.id, 1);
      const isReturning = previousSessions.length > 0;

      // Track login event
      await analyticsEventOps.create({
        id: eventId,
        userId: user.id,
        sessionId: `session_${Date.now()}`,
        eventType: "USER_LOGIN",
        timestamp: new Date(),
        metadata: {
          isReturningUser: isReturning,
        },
      });

      // Track return event if returning user
      if (isReturning) {
        const returnEventId = `event_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        await analyticsEventOps.create({
          id: returnEventId,
          userId: user.id,
          sessionId: `session_${Date.now()}`,
          eventType: "USER_RETURN",
          timestamp: new Date(),
          metadata: {},
        });
      }
    } catch (error) {
      // Don't fail login if analytics fails
      console.error("Error tracking login:", error);
    }

    // Generate JWT token
    const token = await signToken({
      userId: user.id,
      username: user.username,
      email: user.email,
      isGuest: false,
    });

    // Create response with user data and token
    // Token is included for desktop/mobile apps that use Bearer auth
    // Web app uses HTTP-only cookie set below
    const response = HttpResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        isGuest: false,
      },
      token, // For desktop/mobile apps
      success: true,
    });

    // Set secure HTTP-only cookie with JWT token (for web app)
    return setAuthCookie(response, token);
  } catch (error) {
    console.error("Login failed:", error);
    return HttpResponse.json({ error: "Login failed. Please try again." }, { status: 500 });
  }
}
