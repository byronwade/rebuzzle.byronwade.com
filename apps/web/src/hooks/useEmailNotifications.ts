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
  requested?: boolean;
  email: string;
  preference: EmailChoice;
}

const OFF: SavedEmail = { enabled: false, email: "", preference: "daily" };

export function isEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

async function readSubscription(userId: string): Promise<SavedEmail> {
  const response = await fetch(
    `/api/notifications/email/status?${new URLSearchParams({ userId })}`,
    { credentials: "include", cache: "no-store" }
  );
  if (response.status === 401) return OFF;
  if (!response.ok) fail("Couldn’t confirm your reminder settings. Reload to check them.");
  const data = (await response.json()) as Partial<SavedEmail>;
  return {
    enabled: data.enabled === true,
    email: data.email ?? "",
    preference: savedEmailChoice(data.preference),
  };
}

export function useEmailNotifications() {
  const { isAuthenticated, isGuest, userId, user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(OFF);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = useRef(0);
  const owner = isAuthenticated && !authLoading ? userId : null;
  const accountEmail = owner && !isGuest ? (user?.email ?? "") : "";

  useEffect(() => {
    const asked = ++changes.current;
    setSaved(OFF);
    setError(null);
    setIsLoading(false);
    if (owner) {
      void readSubscription(owner)
        .then((status) => {
          if (changes.current === asked) setSaved(status);
        })
        .catch(() => {
          if (changes.current === asked) setError("Couldn’t check reminders. Reload to try again.");
        });
    }
    return () => {
      changes.current++;
    };
  }, [owner]);

  // Neither an older status read nor another player's pending action can update this form.
  const run = useCallback(async (change: (current: () => boolean) => Promise<void>) => {
    const ticket = ++changes.current;
    const current = () => changes.current === ticket;
    setError(null);
    return withLoadingFlag(
      (busy) => {
        if (current()) setIsLoading(busy);
      },
      async () => {
        try {
          await change(current);
          return current();
        } catch (err) {
          const offline = err instanceof TypeError || !(err instanceof Error);
          if (current()) setError(offline ? "No connection. Check it and try again." : err.message);
          return false;
        }
      }
    );
  }, []);

  const subscribe = useCallback(
    (email: string, preference: EmailChoice = saved.preference) =>
      run(async (current) => {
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
        if (!current()) return;
        // The public endpoint accepts requests without disclosing existing addresses.
        // Only the session's own status can confirm a change.
        const status = owner ? await readSubscription(owner) : OFF;
        if (!current()) return;
        if (!status.enabled || status.email.trim().toLowerCase() !== email.trim().toLowerCase()) {
          setSaved({ ...OFF, requested: true, preference: saved.preference });
          return;
        }
        setSaved(status);
        if (status.preference !== preference) {
          fail("Your choice didn’t change. Try again.");
        }
        if (!saved.enabled) {
          toast({
            title: "Email reminders on",
            description: `${emailChoices[preference].title}, around ${emailSendTime(preference)}.`,
            duration: 4000,
          });
        }
      }),
    [owner, run, saved.enabled, saved.preference, toast]
  );

  const choosePreference = useCallback(
    async (preference: EmailChoice) => {
      if (saved.requested || isLoading) return;
      if (!saved.enabled) setSaved({ ...saved, preference });
      else if (owner) await subscribe(saved.email || accountEmail, preference);
    },
    [accountEmail, isLoading, owner, saved, subscribe]
  );

  const unsubscribe = useCallback(
    () =>
      run(async (current) => {
        if (!owner || !saved.enabled) fail("Log in to manage your reminders.");
        const response = await fetch("/api/notifications/email/unsubscribe", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: owner }),
        });
        if (!response.ok) fail("Email could not be turned off. Try again.");
        if (!current()) return;
        setSaved({ ...saved, enabled: false });
        toast({
          title: "Email reminders off",
          description: "You won’t get any more reminder emails.",
          duration: 3000,
        });
      }),
    [owner, run, saved, toast]
  );

  const resetRequest = () => setSaved(OFF);
  return {
    ...saved,
    accountEmail,
    isLoading,
    error,
    subscribe,
    choosePreference,
    unsubscribe,
    resetRequest,
  };
}
