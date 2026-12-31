import { FALLBACK_TIME_ZONE, normalizeTimeZone, TIMEZONE_COOKIE_NAME } from "@/lib/timezone-shared";
import { cookies, getRequest, headers } from "@/server/request";

export {
  buildTimeZoneCookie,
  FALLBACK_TIME_ZONE,
  normalizeTimeZone,
  TIMEZONE_COOKIE_NAME,
} from "@/lib/timezone-shared";

/**
 * Resolve the player's IANA time zone for request-time puzzle day math.
 * Preference: cookie → explicit client zone → Cloudflare's guess from the
 * network address → UTC.
 */
export async function resolveRequestTimeZone(): Promise<string> {
  try {
    const cookieStore = await cookies();
    const fromCookie = normalizeTimeZone(cookieStore.get(TIMEZONE_COOKIE_NAME)?.value);
    if (fromCookie) return fromCookie;
  } catch {
    // cookies() unavailable outside a request
  }

  try {
    const headerStore = await headers();
    const fromExplicitRequest = normalizeTimeZone(headerStore.get("x-rebuzzle-time-zone"));
    if (fromExplicitRequest) return fromExplicitRequest;

    // Cloudflare puts `cf` on the request itself, not in a header.
    const { cf } = getRequest() as Request & { cf?: { timezone?: string } };
    const fromAddress = normalizeTimeZone(cf?.timezone);
    if (fromAddress) return fromAddress;
  } catch {
    // No request to read
  }

  return FALLBACK_TIME_ZONE;
}
