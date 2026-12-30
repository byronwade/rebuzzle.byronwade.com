import { originalArtworkPromotionService } from "@/ai/puzzle-agent/review/original-artwork-promotion-server";
import { listOriginalPictogramCandidates } from "@/ai/puzzle-agent/visual/original-pictograms";
import { sanitizePictogramSvg } from "@/ai/puzzle-agent/visual/sanitize-svg";

/** Selection metadata only; grading and publication independently recheck approval. */
export async function listApprovedOriginalArtwork() {
  const eligible = await originalArtworkPromotionService.listEligibleAssetIds().catch(() => null);
  if (!eligible?.size) return [];
  return listOriginalPictogramCandidates().flatMap((asset) => {
    if (!eligible.has(asset.assetId)) return [];
    const svg = sanitizePictogramSvg(asset.svg);
    if (!svg) return [];
    return [
      {
        id: asset.assetId,
        concept: asset.concept,
        canonicalConcept: asset.concept,
        svg,
        approvedReadings: [...asset.approvedReadings],
        searchAliases: [...asset.searchAliases],
        commonConfusions: [...asset.commonConfusions],
        readingPolicyVersion: asset.readingPolicyVersion,
        provenance: asset.provenance,
      },
    ];
  });
}
