"use client";

import { useEffect } from "react";
import { getLocalPuzzleDate } from "@/lib/game/daily-lock";
import { useRouter } from "@/lib/navigation";
import { usePageData } from "@/lib/page-data";
import { buildTimeZoneCookie, TIMEZONE_COOKIE_NAME } from "@/lib/timezone-shared";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/**
 * Persists the browser IANA time zone so server renders unlock the daily
 * puzzle at the player's local midnight (generation stays one UTC day key).
 *
 * Until the cookie exists the server works from the visitor's network address,
 * which is nearly always right. A page built for one puzzle day returns it as
 * `puzzleDay`, so its data is only loaded again when that day was wrong.
 */
export function SyncTimezoneCookie() {
  const router = useRouter();
  const servedDay = usePageData<{ puzzleDay?: string | null } | null | undefined>()?.puzzleDay;

  useEffect(() => {
    const timeZone = globalThis.Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone;
    if (!timeZone || readCookie(TIMEZONE_COOKIE_NAME) === timeZone) return;

    document.cookie = buildTimeZoneCookie(timeZone);
    if (servedDay && servedDay !== getLocalPuzzleDate(new Date(), timeZone)) router.refresh();
  }, [router, servedDay]);

  return null;
}
