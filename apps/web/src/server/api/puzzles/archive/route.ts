import { db } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { isPublishedPastPuzzle } from "@/lib/game/archive-puzzles";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { toPublicArchivePuzzle } from "@/lib/game/public-archive-puzzle";
import { HttpResponse } from "@/lib/http/response";
import { resolveStableJourneyTimeZone } from "@/lib/journey-timezone";
import { getUserKey, rateLimit } from "@/lib/middleware/rate-limit";
import { hasPlusEntitlement } from "@/lib/storekit/plus-entitlement";
import { resolveRequestTimeZone } from "@/lib/timezone";

const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 30;
const NO_STORE = { "Cache-Control": "private, no-store" };

const archiveIpRateLimit = rateLimit({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyGenerator: (request) => {
    const forwarded = request.headers.get("x-forwarded-for");
    const ip = forwarded?.split(",")[0]?.trim() || "unknown";
    return `rate-limit:puzzle-archive:${ip}`;
  },
});

type ArchiveCursor = { publishedAt: Date; id: string };

function parseLimit(value: string | null): number {
  if (value === null) return DEFAULT_PAGE_LIMIT;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_PAGE_LIMIT;
  return Math.min(parsed, MAX_PAGE_LIMIT);
}

function decodeCursor(value: string | null, localDateKey: string): ArchiveCursor | null | false {
  if (value === null) return null;
  if (value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as {
      publishedAt?: unknown;
      id?: unknown;
    };
    if (typeof decoded.id !== "string" || decoded.id.length === 0) return false;
    if (typeof decoded.publishedAt !== "string") return false;
    const publishedAt = new Date(decoded.publishedAt);
    if (
      !Number.isFinite(publishedAt.getTime()) ||
      publishedAt.toISOString() !== decoded.publishedAt
    ) {
      return false;
    }
    if (!isPublishedPastPuzzle({ active: true, publishedAt }, localDateKey)) return false;
    return { publishedAt, id: decoded.id };
  } catch {
    return false;
  }
}

function encodeCursor(cursor: ArchiveCursor): string {
  return Buffer.from(
    JSON.stringify({ publishedAt: cursor.publishedAt.toISOString(), id: cursor.id })
  ).toString("base64url");
}

/** Read-only catalog of published daily puzzles before the caller's daily date. */
export async function GET(request: Request) {
  try {
    const now = new Date();
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return HttpResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401, headers: NO_STORE }
      );
    }
    const [ipLimit, userLimit] = await Promise.all([
      archiveIpRateLimit(request),
      rateLimit({
        windowMs: 60 * 1000,
        maxRequests: 30,
        keyGenerator: () => getUserKey(`puzzle-archive:${user.userId}`),
      })(request),
    ]);
    if ((ipLimit && !ipLimit.success) || (userLimit && !userLimit.success)) {
      return HttpResponse.json(
        { success: false, error: "Too many archive requests. Slow down." },
        { status: 429, headers: NO_STORE }
      );
    }
    if (!(await hasPlusEntitlement(request))) {
      return HttpResponse.json(
        { success: false, error: "Rebuzzle Plus is required to open the puzzle archive." },
        { status: 403, headers: NO_STORE }
      );
    }
    const requestTimeZone = await resolveRequestTimeZone();
    const timeZone = await resolveStableJourneyTimeZone(user.userId, requestTimeZone);
    const localDateKey = getLocalPuzzleDate(now, timeZone);
    const beforeUtc = new Date(`${localDateKey}T00:00:00.000Z`);
    const url = new URL(request.url);
    const limit = parseLimit(url.searchParams.get("limit"));
    const after = decodeCursor(url.searchParams.get("cursor"), localDateKey);

    if (after === false) {
      return HttpResponse.json(
        { error: "Invalid archive cursor" },
        { status: 400, headers: NO_STORE }
      );
    }

    const rows = await db.puzzleOps.findPublishedBefore({
      beforeUtc,
      limit: limit + 1,
      ...(after ? { after } : {}),
    });
    const pastRows = rows.filter((row) => isPublishedPastPuzzle(row, localDateKey));
    const hasMore = pastRows.length > limit;
    const page = pastRows.slice(0, limit);
    const last = page.at(-1);
    const lastPublishedAt = last?.publishedAt;

    return HttpResponse.json(
      {
        items: page.map(toPublicArchivePuzzle),
        nextCursor:
          hasMore && last && lastPublishedAt instanceof Date
            ? encodeCursor({ publishedAt: lastPublishedAt, id: last.id })
            : null,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Error loading puzzle archive:", error);
    return HttpResponse.json(
      { error: "Unable to load puzzle archive" },
      { status: 500, headers: NO_STORE }
    );
  }
}
