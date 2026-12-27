import { clearAuthCookie } from "@/lib/cookies";
import { HttpResponse } from "@/lib/http/response";

export async function POST() {
  try {
    // Create response
    const response = HttpResponse.json({
      success: true,
      message: "Logged out successfully",
    });

    // Clear authentication cookie
    return clearAuthCookie(response);
  } catch (error) {
    console.error("Logout failed:", error);
    return HttpResponse.json({ error: "Logout failed" }, { status: 500 });
  }
}
