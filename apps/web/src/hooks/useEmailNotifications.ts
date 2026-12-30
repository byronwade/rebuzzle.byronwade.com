"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/hooks/use-toast";
import { fail } from "@/lib/fail";
import {
  type EmailChoice,
  emailChoices,
  emailSendTime,
  savedEmailChoice,
} from "@/lib/notifications/email-preference";
import { withLoadingFlag } from "@/lib/with-loading-flag";

interface SavedEmail {
  enabled: boolean;
  email: string;
  preference: EmailChoice;
}

const OFF: SavedEmail = { enabled: false, email: "", preference: "daily" };

export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function useEmailNotifications() {
  const { isAuthenticated, isGuest, userId, user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(OFF);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A status reply that left before the player's own change must not undo it.
  const changes = useRef(0);
  // Guest accounts carry a made-up address, so only members have one to offer.
  const accountEmail = isAuthenticated && !isGuest ? (user?.email ?? "") : "";

  const checkStatus = useCallback(async () => {
    // Wait for auth to settle — calling the status API before the session cookie
    // exists floods production logs with 401s (header + game-over remounts).
    if (authLoading) return;

    // The endpoint needs a session, so signed-out visitors start from "off".
    // Guests still ask: their subscription is saved by userId.
    if (!(isAuthenticated && userId)) {
      setSaved(OFF);
      return;
    }

    const asked = changes.current;
    try {
      const response = await fetch(
        `/api/notifications/email/status?${new URLSearchParams({ userId })}`,
        { credentials: "include", cache: "no-store" }
      );
      if (asked !== changes.current) return;
      if (response.ok) {
        const data = (await response.json()) as Partial<SavedEmail>;
        setSaved({
          enabled: Boolean(data.enabled),
          email: data.email ?? "",
          preference: savedEmailChoice(data.preference),
        });
      } else if (response.status === 401) {
        // A brief session race. Treat it as off without a retry storm.
        setSaved(OFF);
      }
    } catch (err) {
      console.error("[Notifications] Status check failed:", err);
    }
  }, [authLoading, isAuthenticated, userId]);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  /** Runs one change with shared progress and error state. Resolves to success. */
  const run = useCallback(async (change: () => Promise<void>): Promise<boolean> => {
    setError(null);
    changes.current++;
    return withLoadingFlag(setIsLoading, async () => {
      try {
        await change();
        return true;
      } catch (err) {
        // fetch rejects with a TypeError when there is no connection.
        const offline = err instanceof TypeError || !(err instanceof Error);
        setError(offline ? "No connection. Check it and try again." : err.message);
        return false;
      }
    });
  }, []);

  const save = useCallback(async (email: string, preference: EmailChoice) => {
    const response = await fetch("/api/notifications/email/subscribe", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, preference }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      fail(data?.error ?? "Your email could not be saved. Try again.");
    }
    setSaved({ enabled: true, email: email.toLowerCase().trim(), preference });
  }, []);

  const subscribe = useCallback(
    (email: string, preference: EmailChoice = saved.preference) =>
      run(async () => {
        await save(email, preference);
        toast({
          title: "Email reminders on",
          description: `${emailChoices[preference].title}, around ${emailSendTime(preference)}.`,
          duration: 4000,
        });
      }),
    [run, save, saved.preference, toast]
  );

  /** Before subscribing this only picks an option. After, it saves straight away. */
  const choosePreference = useCallback(
    async (preference: EmailChoice) => {
      const before = saved;
      setSaved({ ...before, preference });
      if (before.enabled && !(await run(() => save(before.email || accountEmail, preference)))) {
        setSaved(before);
      }
    },
    [accountEmail, run, save, saved]
  );

  const unsubscribe = useCallback(
    () =>
      run(async () => {
        const url = "/api/notifications/email/unsubscribe";
        // Signed-out visitors press the same button as a mail app, which answers without a redirect.
        const response = isAuthenticated
          ? await fetch(url, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId }),
            })
          : await fetch(`${url}?${new URLSearchParams({ email: saved.email })}`, {
              method: "POST",
              body: new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
            });
        if (!response.ok) fail("Email could not be turned off. Try again.");
        setSaved((current) => ({ ...current, enabled: false }));
        toast({
          title: "Email reminders off",
          description: "You won’t get any more reminder emails.",
          duration: 3000,
        });
      }),
    [isAuthenticated, run, saved.email, toast, userId]
  );

  return { ...saved, accountEmail, isLoading, error, subscribe, choosePreference, unsubscribe };
}
