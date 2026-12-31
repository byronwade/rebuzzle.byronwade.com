/**
 * The puzzle a reminder is about, or null when there is none to announce. If nobody has opened
 * that day yet, its puzzle is stored now, just as opening the page would. This never calls AI.
 */
export async function puzzleToAnnounce(
  day: string
): Promise<{ difficulty?: number | string } | null> {
  // Loaded only when needed: the puzzle code is large, and most notification requests skip it.
  const { getTodaysPuzzle } = await import("@/server/actions/puzzleGenerationActions");
  const today = await getTodaysPuzzle(undefined, day, { allowAiGenerate: false });
  if (!today.success || !today.puzzle) return null;
  const { difficulty } = today.puzzle as { difficulty?: number | string };
  return { difficulty };
}
