import { db } from "@/db";
import { analyticsEventOps } from "@/db/analytics-ops";
import type { NewEmailSubscription } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { isValidEmail, normalizeEmail, validateUsername } from "@/lib/account-validation";
import { createOrUpdateUser } from "@/lib/auth";
import { setAuthCookie } from "@/lib/cookies";
import { HttpResponse } from "@/lib/http/response";
import { signToken } from "@/lib/jwt";
import { rateLimiters } from "@/lib/middleware/rate-limit";
import { sendSignupWelcomeEmail } from "@/lib/notifications/email-service";
import { hashPassword } from "@/lib/password";
import { cookies } from "@/server/request";

const GUEST_TOKEN_COOKIE = "rebuzzle_guest_token";

export async function POST(request: Request) {
  // Rate limit signup attempts to prevent spam
  const rateLimitResult = await rateLimiters.auth(request);
  if (rateLimitResult && !rateLimitResult.success) {
    return HttpResponse.json(
      { error: "Too many signup attempts. Please try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimitResult.retryAfter || 60),
        },
      }
    );
  }

  try {
    const body = (await request.json()) as {
      username?: unknown;
      email?: unknown;
      password?: unknown;
    };
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!(username && email && password)) {
      return HttpResponse.json(
        { error: "Username, email, and password are required" },
        { status: 400 }
      );
    }

    const usernameError = validateUsername(username);
    if (usernameError) {
      return HttpResponse.json({ error: usernameError }, { status: 400 });
    }

    // Validate password length
    if (password.length < 6) {
      return HttpResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    // Validate email format
    if (!isValidEmail(email)) {
      return HttpResponse.json({ error: "Invalid email format" }, { status: 400 });
    }
    if (email.endsWith("@guest.rebuzzle.local")) {
      return HttpResponse.json(
        { error: "Choose an email address outside the guest domain" },
        { status: 400 }
      );
    }

    // Check if user already exists (excluding guest accounts)
    const existingUser = await db.userOps.findByEmail(email);
    if (existingUser && !existingUser.isGuest) {
      return HttpResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    // Usernames are public profile URLs, so they must be unique.
    if (await db.userOps.isUsernameTaken(username)) {
      return HttpResponse.json({ error: "That username is taken." }, { status: 409 });
    }

    // Hash the password
    const passwordHash = await hashPassword(password);

    // Check if we have a guest token to convert
    const cookieStore = await cookies();
    const guestToken = cookieStore.get(GUEST_TOKEN_COOKIE)?.value;

    let userId: string;
    let convertedFromGuest = false;

    if (guestToken) {
      // Try to find and convert guest account
      const guestUser = await db.userOps.findByGuestToken(guestToken);

      if (guestUser) {
        // Convert guest to full user (keeps all stats!)
        const convertedUser = await db.userOps.convertGuestToUser(guestUser.id, {
          username,
          email,
          passwordHash,
        });

        if (convertedUser) {
          userId = convertedUser.id;
          convertedFromGuest = true;
          console.log(`[Auth] Converted guest ${guestUser.id} to an account`);
        } else {
          // Conversion failed, create new user
          userId = `user_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        }
      } else {
        // No guest found, create new user
        userId = `user_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      }
    } else {
      // No guest token, create new user
      userId = `user_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    }

    // If we didn't convert a guest, create new user in database
    if (!convertedFromGuest) {
      const success = await createOrUpdateUser({
        id: userId,
        username,
        email,
        passwordHash,
      });

      if (!success) {
        return HttpResponse.json(
          { error: "Failed to create account. Please try again." },
          { status: 500 }
        );
      }

      // Initialize stats for new user
      try {
        const existingStats = await db.userStatsOps.findByUserId(userId);
        if (!existingStats) {
          await db.userStatsOps.create({
            id: `stats_${userId}`,
            userId: userId,
            points: 0,
            streak: 0,
            maxStreak: 0,
            totalGames: 0,
            wins: 0,
            level: 1,
            dailyChallengeStreak: 0,
            perfectSolves: 0,
            clutchSolves: 0,
            speedSolves: 0,
            totalTimePlayed: 0,
            noHintStreak: 0,
            maxNoHintStreak: 0,
            consecutivePerfect: 0,
            maxConsecutivePerfect: 0,
            weekendSolves: 0,
            easyPuzzlesSolved: 0,
            mediumPuzzlesSolved: 0,
            hardPuzzlesSolved: 0,
            sharedResults: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
            // Psychological engagement fields
            streakFreezes: 1, // Start with 1 free freeze
            streakShields: 0,
            luckySolveCount: 0,
          });
        }
      } catch (statsError) {
        // Log with context for debugging - stats will be created on first game play
        console.error(`[Signup] Failed to create user stats for ${userId}:`, statsError);
      }
    }

    // Track signup event (non-blocking)
    try {
      const eventId = `event_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      await analyticsEventOps.create({
        id: eventId,
        userId,
        sessionId: `session_${Date.now()}`,
        eventType: "USER_SIGNUP",
        timestamp: new Date(),
        metadata: {
          username,
          // Don't log email in analytics for privacy
        },
      });
    } catch (error) {
      // Non-blocking: analytics failure shouldn't affect user experience
      console.error(`[Signup] Analytics tracking failed for ${userId}:`, error);
    }

    // Auto-subscribe to email notifications (opt-in by default)
    try {
      const subscriptionsCollection = getCollection<NewEmailSubscription>("emailSubscriptions");
      const normalizedEmail = email;

      // Check if subscription already exists
      const existing = await subscriptionsCollection.findOne({
        email: normalizedEmail,
      });

      if (existing) {
        // Link it to the new account. An address that unsubscribed stays off
        // until its owner turns email back on in Settings.
        await subscriptionsCollection.updateOne(
          { email: normalizedEmail },
          { $set: { userId, updatedAt: new Date() } }
        );
      } else {
        // Create new subscription
        const newSubscription: NewEmailSubscription = {
          id: crypto.randomUUID(),
          email: normalizedEmail,
          userId,
          enabled: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await subscriptionsCollection.insertOne(newSubscription);
      }
    } catch (error) {
      // Non-blocking: subscription failure shouldn't affect signup
      console.error(`[Signup] Email subscription creation failed for ${userId}:`, error);
    }

    // Send welcome email (non-blocking)
    try {
      await sendSignupWelcomeEmail(email, username);
    } catch (error) {
      // Non-blocking: welcome email failure shouldn't affect signup
      console.error(`[Signup] Welcome email failed for ${userId}:`, error);
    }

    // Create JWT for the new user
    const jwt = await signToken({
      userId,
      username,
      email,
      isGuest: false,
    });

    // Native clients send a device ID and disable cookie storage. It only
    // selects the response format. The new account above owns this session.
    const nativeClient = request.headers.get("X-Device-Id")?.trim();
    const response = HttpResponse.json({
      success: true,
      ...(nativeClient ? { token: jwt } : {}),
      user: {
        id: userId,
        username,
        email,
        isGuest: false,
      },
      message: convertedFromGuest
        ? "Account created! Your game progress has been saved."
        : "Account created successfully!",
      convertedFromGuest,
    });
    response.headers.set("Cache-Control", "private, no-store");

    // Set canonical auth cookie (also clears legacy auth_token)
    setAuthCookie(response, jwt);

    // Clear guest token cookie (no longer needed)
    response.cookies.delete(GUEST_TOKEN_COOKIE);

    return response;
  } catch (error) {
    console.error("Signup failed:", error);
    return HttpResponse.json({ error: "Signup failed. Please try again." }, { status: 500 });
  }
}
