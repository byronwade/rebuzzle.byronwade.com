"use client";

/**
 * Lazy Guest Creation Hook
 *
 * Only creates guest account when user starts interacting with puzzles,
 * not on initial page load. This keeps stats clean and reduces spam.
 */

import { useCallback, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

interface GuestSession {
  userId: string | null;
  isNewGuest: boolean;
}

interface LazyGuestResult {
  ensureGuest: () => Promise<GuestSession | null>;
  isCreating: boolean;
  error: string | null;
}

/**
 * One creation request per page, shared by every caller (idle warm-up and the
 * first guess). The endpoint is rate limited per IP, so duplicate or looping
 * requests can lock a whole household or classroom out of playing.
 */
let inFlight: Promise<GuestSession | null> | null = null;

export function useLazyGuest(): LazyGuestResult {
  const { isAuthenticated, userId, refreshAuth } = useAuth();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ensureGuest = useCallback(async (): Promise<GuestSession | null> => {
    // Already authenticated (either registered or guest)
    if (isAuthenticated && userId) {
      return { userId, isNewGuest: false };
    }

    if (inFlight) {
      return inFlight;
    }

    setIsCreating(true);
    setError(null);

    inFlight = (async (): Promise<GuestSession | null> => {
      try {
        // The guest cookie identifies a returning guest
        const response = await fetch("/api/auth/guest/lazy", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });

        if (response.ok) {
          const data = (await response.json()) as {
            success?: boolean;
            user?: { id: string };
            isNewGuest?: boolean;
            alreadyAuthenticated?: boolean;
            isAuthenticated?: boolean;
            error?: string;
          };
          if (data.success && data.user) {
            // Drop the old id backup; the server no longer accepts it
            try {
              localStorage.removeItem("rebuzzle_guest_id");
            } catch {}
            // Refresh auth context to pick up new / existing session
            await refreshAuth();
            setIsCreating(false);
            return { userId: data.user.id, isNewGuest: data.isNewGuest === true };
          }
          // Legacy response shape — cookie already present
          if (data.alreadyAuthenticated || data.isAuthenticated) {
            await refreshAuth();
            setIsCreating(false);
            return { userId: null, isNewGuest: false };
          }
          setError(data.error || "Failed to create guest session");
          setIsCreating(false);
          return null;
        }

        setError(
          response.status === 429
            ? "Too many sessions started from this network. Wait a few minutes and try again."
            : "Failed to create guest session"
        );
        setIsCreating(false);
        return null;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
        setIsCreating(false);
        return null;
      }
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }, [isAuthenticated, userId, refreshAuth]);

  return { ensureGuest, isCreating, error };
}
