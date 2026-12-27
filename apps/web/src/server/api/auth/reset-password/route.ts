import { timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import type { User } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { noteCredentialsChanged } from "@/lib/auth/session-revocation";
import { HttpResponse } from "@/lib/http/response";
import { rateLimit } from "@/lib/middleware/rate-limit";
import { hashPassword } from "@/lib/password";

const resetPasswordLimit = rateLimit({
  name: "reset-password",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
});

/**
 * Constant-time string comparison to prevent timing attacks
 */
function safeCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // Compare with self to maintain constant time even for length mismatch
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * POST /api/auth/reset-password
 * Reset password with token
 */
export async function POST(request: Request) {
  const limit = await resetPasswordLimit(request);
  if (limit && !limit.success) {
    return HttpResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } }
    );
  }

  // Add random delay to prevent timing attacks (50-200ms)
  await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * 150));

  try {
    const { token, password } = (await request.json()) as { token?: unknown; password?: unknown };

    if (typeof token !== "string" || typeof password !== "string" || !(token && password)) {
      return HttpResponse.json({ error: "Token and password are required" }, { status: 400 });
    }

    // Validate password length
    if (password.length < 6) {
      return HttpResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    // Find users with non-expired reset tokens (we'll compare tokens safely after)
    const usersCollection = getCollection<User>("users");
    const usersWithActiveTokens = await usersCollection
      .find({
        resetToken: { $exists: true },
        resetTokenExpiry: { $gt: new Date() },
      })
      .toArray();

    // Use constant-time comparison to find matching token
    const user = usersWithActiveTokens.find(
      (u) => u.resetToken && safeCompare(u.resetToken, token)
    );

    if (!user) {
      return HttpResponse.json({ error: "Invalid or expired reset token" }, { status: 400 });
    }

    // Hash new password
    const passwordHash = await hashPassword(password);

    // Update user password and clear reset token
    // A reset means the old password may be compromised: sign out everywhere.
    const changedAt = new Date();
    await db.userOps.update(user.id, {
      passwordHash,
      passwordChangedAt: changedAt,
      resetToken: undefined,
      resetTokenExpiry: undefined,
    });
    noteCredentialsChanged(user.id, changedAt);

    return HttpResponse.json({
      success: true,
      message: "Password has been reset successfully. You can now log in with your new password.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return HttpResponse.json(
      { error: "Failed to reset password. Please try again." },
      { status: 500 }
    );
  }
}
