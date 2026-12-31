import { z } from "zod";
import {
  CANONICAL_MAX_SIDE,
  CANONICAL_MAX_URL_LENGTH,
  CANONICAL_PNG_URL,
  readCanonicalPng,
} from "./canonical-image";

export const MAX_CANONICAL_BOARD_HEIGHT = 2_000;
export const CANONICAL_BOARD_HEIGHT_LIMIT_MESSAGE =
  "Review and publishing support boards up to 2,000 pixels tall. Shorten its stacked clues before Eve review, or save it as a draft to keep editing.";
const CanonicalRasterSchema = z
  .object({
    pngDataUrl: z.string().max(CANONICAL_MAX_URL_LENGTH).regex(CANONICAL_PNG_URL),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    width: z.number().int().min(1).max(CANONICAL_MAX_SIDE),
    height: z.number().int().min(1).max(CANONICAL_MAX_SIDE),
  })
  .strict();
const CanonicalProfileVariantsSchema = z
  .object({
    "compact-320": CanonicalRasterSchema.optional(),
    "mobile-375": CanonicalRasterSchema.optional(),
    "mobile-375-medium": CanonicalRasterSchema.optional(),
  })
  .strict();
export const CanonicalBoardSchema = CanonicalRasterSchema.extend({
  version: z.literal(1),
  sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  /** Optional responsive rasters; absent on legacy canonical boards. */
  profileVariants: CanonicalProfileVariantsSchema.optional(),
}).strict();

/** The server's full check: every field against the schema, then the picture itself. */
export async function validateCanonicalBoard(value: unknown): Promise<Uint8Array<ArrayBuffer>> {
  return readCanonicalPng(CanonicalBoardSchema.parse(value));
}
