import { generateImageTile } from "@/ai/puzzle-agent/visual/generate-image-tile";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { requireStudioUser } from "@/lib/ugc/require-studio-user";
import {
  consumeStudioAiGeneration,
  getStudioAiQuota,
  refundStudioAiGeneration,
} from "@/lib/ugc/studio-ai-quota";
import { STUDIO_AI_GENERATION_LIMIT } from "@/lib/ugc/studio-marks";

type GenerateBody = {
  concept?: string;
  prompt?: string;
};

/** GET /api/studio/generate — remaining Studio AI generations. */
export async function GET(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const gate = await requireStudioUser(auth);
  if (!gate.ok) {
    return HttpResponse.json({ error: gate.error }, { status: gate.status });
  }

  const quota = await getStudioAiQuota(auth.userId);
  return HttpResponse.json(quota);
}

/**
 * POST /api/studio/generate — reserve one shared Studio AI generation credit.
 * Returns an image layer payload ready to place on the Studio artboard.
 */
export async function POST(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const gate = await requireStudioUser(auth);
  if (!gate.ok) {
    return HttpResponse.json({ error: gate.error }, { status: gate.status });
  }

  let body: GenerateBody;
  try {
    body = (await request.json()) as GenerateBody;
  } catch {
    return HttpResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const concept = (body.concept ?? "").trim().slice(0, 48);
  if (concept.length < 2) {
    return HttpResponse.json(
      { error: "Describe what to draw (at least 2 characters)." },
      { status: 400 }
    );
  }

  const prompt =
    (body.prompt ?? "").trim().slice(0, 400) ||
    `Simple recognizable ${concept} for a rebus puzzle tile`;

  const quota = await consumeStudioAiGeneration(auth.userId);
  if (!quota) {
    const currentQuota = await getStudioAiQuota(auth.userId);
    return HttpResponse.json(
      {
        error: `AI generator limit reached (${STUDIO_AI_GENERATION_LIMIT} per account).`,
        ...currentQuota,
      },
      { status: 403 }
    );
  }

  let generated: Awaited<ReturnType<typeof generateImageTile>>;
  try {
    generated = await generateImageTile({
      concept,
      prompt,
      alt: concept,
    });
  } catch {
    await refundStudioAiGeneration(auth.userId);
    const currentQuota = await getStudioAiQuota(auth.userId);
    return HttpResponse.json(
      {
        error: "Could not generate that image — try a simpler subject.",
        ...currentQuota,
      },
      { status: 502 }
    );
  }

  if (!generated.ok || !generated.src) {
    await refundStudioAiGeneration(auth.userId);
    const currentQuota = await getStudioAiQuota(auth.userId);
    return HttpResponse.json(
      {
        error: "Could not generate that image — try a simpler subject.",
        ...currentQuota,
      },
      { status: 502 }
    );
  }

  return HttpResponse.json({
    layer: {
      kind: "image" as const,
      concept,
      prompt,
      alt: generated.alt || concept,
      src: generated.src,
    },
    ...quota,
  });
}
