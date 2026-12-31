import type { PublicGameData } from "./actions/gameActions";
import { cachedPublicData } from "./cache";
import { after, requestScope } from "./request-scope";

// A named Workers cache is separate from HTTP responses. Only the projected,
// answer-free clue can cross isolates. Sessions, locks and previews never enter it.
const CACHE_NAME = "rebuzzle-public-clue-v1";
const TTL_SECONDS = 30;
const cacheKey = (day: string) => `https://rebuzzle.byronwade.com/_clues/${day}`;
type Published = { board: PublicGameData; expires: number };

function usable(board: PublicGameData, day: string) {
  return Boolean(
    board?.id &&
      board.metadata?.publishedAt === day &&
      !("answer" in board) &&
      !("keyword" in board.metadata) &&
      board.explanation === "" &&
      board.isCompleted === false &&
      board.leaderboard?.length === 0 &&
      board.blogPost === null
  );
}

async function readThrough(
  day: string,
  load: () => Promise<PublicGameData | null>
): Promise<Published | null> {
  let edge: Cache | undefined;
  if (typeof caches !== "undefined") {
    try {
      edge = await caches.open(CACHE_NAME);
      const hit = await edge.match(cacheKey(day));
      if (hit?.ok) {
        const { board, expires } = (await hit.json()) as Published;
        const remaining = expires - Date.now();
        if (
          Number.isFinite(expires) &&
          remaining > 0 &&
          remaining <= TTL_SECONDS * 1000 &&
          usable(board, day)
        ) {
          return { board, expires };
        }
      }
    } catch {
      // A cache miss or an unavailable POP must not block the database path.
    }
  }
  const board = await load();
  if (!board || !usable(board, day)) return null;
  const expires = Date.now() + TTL_SECONDS * 1000;
  if (edge) {
    const cache = edge;
    after(() =>
      cache
        .put(
          cacheKey(day),
          Response.json(
            { board, expires },
            {
              headers: { "Cache-Control": `public, max-age=${TTL_SECONDS}` },
            }
          )
        )
        .catch(() => {})
    );
  }
  return { board, expires };
}

export async function cachedActiveBoard(day: string, load: () => Promise<PublicGameData | null>) {
  if (!requestScope.getStore()) return load();
  const cached = await cachedPublicData(
    `public-board:${day}`,
    TTL_SECONDS,
    ["daily-puzzle", `daily-puzzle-${day}`],
    () => readThrough(day, load),
    (entry) => entry?.expires ?? 0
  );
  return cached?.board ?? null;
}

export function invalidateActiveBoard(day?: string) {
  if (typeof caches === "undefined" || !requestScope.getStore()) return;
  const now = Date.now();
  // At any UTC instant up to three local calendar dates may be live.
  const days = day
    ? [day]
    : [-1, 0, 1].map((delta) => new Date(now + delta * 86_400_000).toISOString().slice(0, 10));
  after(async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(days.map((date) => cache.delete(cacheKey(date))));
  });
}
