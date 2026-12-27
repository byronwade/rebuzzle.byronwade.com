import { listAllTechniques } from "@/ai/puzzle-agent/technique-library";
import {
  CURATED_PICTOGRAM_READING_POLICY_VERSION,
  getCuratedPictogramReadingPolicy,
  listCuratedPictogramIds,
  resolveCuratedPictogram,
} from "@/ai/puzzle-agent/visual/curated-pictograms";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { listApprovedOriginalArtwork } from "@/lib/ugc/original-artwork-catalog";
import { requireStudioUser } from "@/lib/ugc/require-studio-user";
import { getStudioAiQuota } from "@/lib/ugc/studio-ai-quota";
import { STUDIO_MARKS } from "@/lib/ugc/studio-marks";

/** GET /api/studio/catalog — pictogram + technique pickers for Studio. */
export async function GET(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const gate = await requireStudioUser(auth);
  if (!gate.ok) {
    return HttpResponse.json({ error: gate.error }, { status: gate.status });
  }

  const pictograms = listCuratedPictogramIds()
    .map((id) => {
      const resolved = resolveCuratedPictogram(id);
      if (!resolved) return null;
      return {
        id: resolved.assetId,
        concept: resolved.canonicalConcept,
        svg: resolved.svg,
        ...getCuratedPictogramReadingPolicy(resolved.assetId),
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => a.concept.localeCompare(b.concept));

  const aiQuota = await getStudioAiQuota(auth.userId);

  return HttpResponse.json({
    pictograms: [...pictograms, ...(await listApprovedOriginalArtwork())],
    readingPolicyVersion: CURATED_PICTOGRAM_READING_POLICY_VERSION,
    marks: STUDIO_MARKS,
    aiQuota,
    techniques: listAllTechniques().map((technique) => ({
      id: technique.id,
      name: technique.name,
      summary: technique.summary,
    })),
  });
}
