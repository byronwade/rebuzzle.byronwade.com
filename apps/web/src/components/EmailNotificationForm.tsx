"use client";

import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { isEmailAddress, useEmailNotifications } from "@/hooks/useEmailNotifications";
import { useIsClient } from "@/lib/hooks/use-is-client";
import {
  type EmailChoice,
  emailChoices,
  emailSendTime,
} from "@/lib/notifications/email-preference";
import { cn } from "@/lib/utils";

export function EmailNotificationForm() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const {
    enabled,
    requested,
    resetRequest,
    email: savedEmail,
    preference,
    accountEmail,
    isLoading,
    error,
    subscribe,
    choosePreference,
    unsubscribe,
  } = useEmailNotifications();
  const [typed, setTyped] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useIsClient();
  const email = typed ?? (savedEmail || accountEmail);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isLoading || requested || enabled) return;
    if (!isEmailAddress(email)) {
      setEmailError(
        email.trim() ? "Check the address, like you@example.com." : "Enter your email address."
      );
      input.current?.focus();
      return;
    }
    if (await subscribe(email.trim(), preference)) setTyped(null);
  };

  if (!mounted) {
    return <div aria-hidden className="h-[19rem] animate-pulse rounded-md bg-inset" />;
  }

  const problem = emailError ?? error;
  const spinner = (
    <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" data-icon="inline-start" />
  );

  return (
    <form className="space-y-4" noValidate onSubmit={(event) => void submit(event)}>
      <div>
        <h3 className="font-medium text-foreground text-sm" id="email-reminder-title">
          Email
        </h3>
        {!requested && (
          <p className="mt-0.5 text-muted-foreground text-sm">
            Pick one. Never more than one a day.
          </p>
        )}
      </div>

      <RadioGroup
        aria-busy={isLoading}
        aria-labelledby="email-reminder-title"
        className={requested ? "hidden" : "gap-1"}
        onValueChange={(value) => {
          // Ignored rather than disabled while saving, or arrow keys would lose their place.
          if (!isLoading) void choosePreference(value as EmailChoice);
        }}
        value={preference}
      >
        {(Object.keys(emailChoices) as EmailChoice[]).map((choice) => {
          // A streak belongs to a player, so it needs a session to watch.
          const locked = choice === "streak" && !(isAuthenticated || authLoading);
          return (
            <Label
              className={cn(
                "-mx-2 flex items-start gap-3 rounded-lg p-2 font-normal",
                locked || requested ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/60"
              )}
              htmlFor={`email-${choice}`}
              key={choice}
            >
              <RadioGroupItem
                className="mt-0.5 shrink-0"
                disabled={locked || requested}
                id={`email-${choice}`}
                value={choice}
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block font-medium text-foreground text-sm">
                  {emailChoices[choice].title}
                </span>
                <span className="block text-muted-foreground text-sm leading-snug">
                  {locked
                    ? "Play a daily puzzle first to start a streak."
                    : `Around ${emailSendTime(choice)}. ${emailChoices[choice].note}`}
                </span>
              </span>
            </Label>
          );
        })}
      </RadioGroup>

      {requested ? (
        <div className="space-y-3">
          <p className="text-sm" role="status">
            Request received. Log in with that email to change existing reminders. To stop them, use
            Unsubscribe in a reminder.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button asChild className="px-2" size="lg">
              <Link href="/login">Log in</Link>
            </Button>
            <Button
              className="px-2"
              onClick={resetRequest}
              size="lg"
              type="button"
              variant="outline"
            >
              Different email
            </Button>
          </div>
        </div>
      ) : enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-1.5 text-sm text-success">
            <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">
              {savedEmail ? `On for ${savedEmail}` : "Email is on"}
            </span>
          </p>
          <Button disabled={isLoading} onClick={() => void unsubscribe()} variant="outline">
            {isLoading ? spinner : null}
            Turn off
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Label className="sr-only" htmlFor="notification-email">
            Email address
          </Label>
          <Input
            aria-describedby={problem ? "notification-email-error" : undefined}
            aria-invalid={Boolean(emailError)}
            autoComplete="email"
            className="h-11 sm:flex-1"
            disabled={isLoading}
            id="notification-email"
            inputMode="email"
            name="email"
            onChange={(event) => {
              setTyped(event.target.value);
              setEmailError(null);
            }}
            placeholder="you@example.com…"
            ref={input}
            spellCheck={false}
            type="email"
            value={email}
          />
          <Button disabled={isLoading} size="lg" type="submit">
            {isLoading ? (
              spinner
            ) : (
              <Mail aria-hidden className="h-4 w-4" data-icon="inline-start" />
            )}
            Email me
          </Button>
        </div>
      )}

      <div aria-live="polite">
        {problem ? (
          <p className="text-destructive text-sm" id="notification-email-error">
            {problem}
          </p>
        ) : null}
      </div>
      {isAuthenticated || authLoading || requested ? null : (
        <p className="text-muted-foreground text-xs">
          Already getting these?{" "}
          <Link className="text-link underline underline-offset-2" href="/login">
            Log in
          </Link>{" "}
          to change your choice.
        </p>
      )}
    </form>
  );
}
