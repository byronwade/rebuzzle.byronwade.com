/**
 * Optional AI image tile for hybrid rebus boards.
 * Uses Cloudflare Workers AI image models with a locked Rebuzzle illustration style.
 */

import type { CloudflareImageModelId } from "agents/models/ai-sdk";
import { generateImage } from "ai";
import { assertWorkersAIConfigured, getWorkersAI } from "@/ai/client";
import { AI_CONFIG, resolveWorkersAiModelId } from "@/ai/config";
import { IMAGE_TILE_STYLE_GUIDE } from "./style";

export type GenerateImageTileInput = {
  concept: string;
  prompt: string;
  alt: string;
};

export type GenerateImageTileResult = {
  ok: boolean;
  src?: string;
  alt: string;
  model?: string;
  error?: string;
};

const IMAGE_MODEL_CHAIN = [
  process.env.REBUZZLE_IMAGE_MODEL,
  AI_CONFIG.image.workersAi,
  "@cf/black-forest-labs/flux-2-klein-4b",
].filter((m): m is string => Boolean(m));

export async function generateImageTile(
  input: GenerateImageTileInput
): Promise<GenerateImageTileResult> {
  const alt = input.alt.trim().slice(0, 120) || "Puzzle illustration";
  const concept = input.concept.trim().slice(0, 48);
  if (!concept) return { ok: false, alt, error: "missing_recognition_concept" };
  const subject = input.prompt.trim().slice(0, 400);
  const prompt = [
    IMAGE_TILE_STYLE_GUIDE,
    "",
    `Required recognizable subject: ${concept}.`,
    subject,
    "",
    "Square tile. ONE instantly recognizable subject. Bold silhouette. No text in the image.",
    "Avoid abstract blobs, busy backgrounds, collages, and tiny unreadable details.",
  ].join("\n");

  assertWorkersAIConfigured();

  let lastError = "no_model";
  for (const modelId of IMAGE_MODEL_CHAIN) {
    try {
      const resolvedId = resolveWorkersAiModelId(modelId) as CloudflareImageModelId;
      const result = await generateImage({
        model: getWorkersAI().image(resolvedId),
        prompt,
        aspectRatio: "1:1",
        maxRetries: 0,
        providerOptions: {
          cloudflare: {
            metadata: { app: "rebuzzle", operation: "puzzle-image" },
          },
        },
      });

      const file = result.image;
      if (!file) {
        lastError = "empty_image";
        continue;
      }

      const mediaType = file.mediaType || "image/png";
      const base64 = file.base64;
      if (!base64 || base64.length > 400_000) {
        // Keep Mongo documents sane — skip oversized tiles
        lastError = "image_too_large";
        continue;
      }

      return {
        ok: true,
        src: `data:${mediaType};base64,${base64}`,
        alt,
        model: modelId,
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "generate_failed";
    }
  }

  return { ok: false, alt, error: lastError };
}
