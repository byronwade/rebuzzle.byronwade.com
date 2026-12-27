/**
 * AI API Test Endpoint — Cloudflare Workers AI
 *
 * REQUIRES ADMIN AUTHENTICATION.
 */

import { isWorkersAiAvailable } from "@/ai/binding";
import { generateAIText } from "@/ai/client";
import { AI_CONFIG, validateApiKeys } from "@/ai/config";
import { userOps } from "@/db/operations";
import { issuedBeforePasswordChange } from "@/lib/auth/session-revocation";
import type { HttpRequest } from "@/lib/http/response";
import { HttpResponse } from "@/lib/http/response";
import { verifyToken } from "@/lib/jwt";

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

export async function GET(request: HttpRequest) {
  const auth = await verifyAdmin(request);
  if (!auth.isAdmin) {
    return HttpResponse.json({ error: auth.error }, { status: 401 });
  }

  try {
    const keyValidation = validateApiKeys();
    const bindingAvailable = isWorkersAiAvailable();
    const startTime = Date.now();

    let result: {
      text: string;
      usage?: unknown;
      finishReason?: string;
      modelUsed?: string;
    } | null = null;
    let lastError: Error | null = null;

    try {
      result = await generateAIText({
        prompt: "Say 'Hello' in one word.",
        modelType: "fast",
        temperature: 0.3,
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }

    if (!result) {
      return HttpResponse.json(
        {
          success: false,
          error: "Workers AI model test failed",
          workersAi: {
            bindingAvailable,
            provider: keyValidation.provider,
            model: AI_CONFIG.models.workersAi.fast,
          },
          lastError: lastError ? { name: lastError.name, message: lastError.message } : null,
        },
        { status: 500 }
      );
    }

    return HttpResponse.json({
      success: true,
      message: "Workers AI is working!",
      test: {
        response: result.text,
        duration: `${Date.now() - startTime}ms`,
        tokens: result.usage,
        finishReason: result.finishReason,
        modelUsed: result.modelUsed ?? AI_CONFIG.models.workersAi.fast,
      },
      config: {
        provider: "workers-ai",
        puzzleAgentModel: AI_CONFIG.puzzleAgent.model,
        bindingAvailable,
      },
    });
  } catch (error) {
    console.error("[AI Test] Error:", error);
    return HttpResponse.json(
      {
        success: false,
        error: "AI API test failed",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
