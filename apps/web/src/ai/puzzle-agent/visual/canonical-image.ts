/**
 * What the board needs to show a stored picture. The schema lives in
 * `canonical-contract.ts`, so players don't download a validation library to
 * see a puzzle.
 */
export const CANONICAL_MAX_BYTES = 1_048_576;
export const CANONICAL_MAX_SIDE = 2048;
const PNG_URL_PREFIX = "data:image/png;base64,";
export const CANONICAL_MAX_URL_LENGTH =
  PNG_URL_PREFIX.length + 4 * Math.ceil(CANONICAL_MAX_BYTES / 3);
export const CANONICAL_PNG_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;

export type CanonicalBoardProfileId =
  | "compact-320"
  | "mobile-375"
  | "mobile-375-medium"
  | "desktop-768";

interface CanonicalRaster {
  pngDataUrl: string;
  sha256: string;
  width: number;
  height: number;
}

export interface CanonicalBoard extends CanonicalRaster {
  version: 1;
  sourceFingerprint: string;
  /** Optional responsive rasters; absent on legacy canonical boards. */
  profileVariants?: Partial<
    Record<Exclude<CanonicalBoardProfileId, "desktop-768">, CanonicalRaster>
  >;
}

/** Select an exact-size raster when available, preserving legacy fallback. */
export function canonicalBoardForProfile(
  board: CanonicalBoard,
  profileId: CanonicalBoardProfileId
): CanonicalBoard {
  if (profileId === "desktop-768") return board;
  const variant = board.profileVariants?.[profileId];
  return variant ? { ...board, ...variant } : board;
}

const isSide = (value: number) => value >= 1 && value <= CANONICAL_MAX_SIDE;

/**
 * The last check before any pixels are displayed. The server has already held
 * the whole record against its schema, so this repeats what decides the picture:
 * its size, its type, its dimensions and its fingerprint.
 */
export async function readCanonicalPng(board: CanonicalBoard): Promise<Uint8Array<ArrayBuffer>> {
  if (
    board.version !== 1 ||
    board.pngDataUrl.length > CANONICAL_MAX_URL_LENGTH ||
    !CANONICAL_PNG_URL.test(board.pngDataUrl) ||
    !isSide(board.width) ||
    !isSide(board.height)
  )
    throw new Error("Invalid canonical board");
  const encoded = board.pngDataUrl.slice(PNG_URL_PREFIX.length);
  const decoded = atob(encoded);
  if (decoded.length > CANONICAL_MAX_BYTES || decoded.length < 33 || btoa(decoded) !== encoded)
    throw new Error("Invalid canonical PNG encoding");
  const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  if ([137, 80, 78, 71, 13, 10, 26, 10].some((n, i) => bytes[i] !== n))
    throw new Error("Invalid canonical PNG");
  const view = new DataView(bytes.buffer);
  if (
    view.getUint32(8) !== 13 ||
    view.getUint32(12) !== 0x49484452 ||
    view.getUint32(16) !== board.width ||
    view.getUint32(20) !== board.height
  )
    throw new Error("Canonical PNG dimensions mismatch");
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("");
  if (hash !== board.sha256) throw new Error("Canonical PNG integrity mismatch");
  return bytes;
}
