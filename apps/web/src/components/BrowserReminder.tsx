"use client";

import { BellRing, CheckCircle2, Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  changeReminderHour,
  type ReminderState,
  readReminder,
  sendTestReminder,
  turnOffReminder,
  turnOnReminder,
} from "@/lib/notifications/browser-client";
import { type ReminderHour, reminderHours } from "@/lib/notifications/reminder-hours";
import { withLoadingFlag } from "@/lib/with-loading-flag";

function clockLabel(hour: ReminderHour): string {
  return new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(
    new Date(2026, 0, 1, hour)
  );
}

/** Reminder times follow the player's saved puzzle day, which can differ from
 * this device while traveling. Only then is the zone worth naming. */
function zoneNote(timeZone: string): string {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return timeZone === here ? "" : ` (${timeZone.replace(/_/g, " ")} time)`;
}

const UNAVAILABLE_HERE: Partial<Record<ReminderState["status"], string>> = {
  unsupported: "This browser can’t show notifications. Email works on any device.",
  install:
    "On iPhone and iPad, add Rebuzzle to your Home Screen first. Tap Share, then Add to Home Screen, and open it from there.",
  blocked:
    "Notifications are blocked for this site. Allow them in your browser’s site settings, then reload this page.",
};

/** Daily notification for this one browser. Nothing is requested until a tap. */
export function BrowserReminder() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [key, setKey] = useState("");
  const [state, setState] = useState<ReminderState | null>(null);
  const [hour, setHour] = useState<ReminderHour>(reminderHours[0]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ failed: boolean; text: string } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let current = true;
    readReminder().then(
      (found) => {
        if (!current) return;
        setKey(found.key);
        setState(found.state);
        if (found.state.status === "on") setHour(found.state.hour);
      },
      () => {
        if (current) setState({ status: "unavailable" });
      }
    );
    return () => {
      current = false;
    };
  }, [authLoading]);

  const change = async (action: () => Promise<ReminderState>, done?: string) => {
    if (busy) return;
    setNotice(null);
    await withLoadingFlag(setBusy, async () => {
      try {
        const next = await action();
        setState(next);
        if (next.status === "on") setHour(next.hour);
        if (done) setNotice({ failed: false, text: done });
      } catch (error) {
        const offline = error instanceof TypeError || !(error instanceof Error);
        setNotice({
          failed: true,
          text: offline ? "No connection. Check it and try again." : error.message,
        });
        // Show the hour that is still saved, not the one that failed.
        if (state?.status === "on") setHour(state.hour);
      }
    });
  };

  if (state?.status === "unavailable") return null;
  if (!state) {
    return (
      <Section>
        <div aria-hidden className="h-24 animate-pulse rounded-md bg-inset" />
      </Section>
    );
  }

  const reason = UNAVAILABLE_HERE[state.status];
  if (reason) {
    return (
      <Section>
        <p className="text-muted-foreground text-sm">{reason}</p>
      </Section>
    );
  }
  if (!isAuthenticated) {
    return (
      <Section>
        <p className="text-muted-foreground text-sm">
          <Link className="text-link underline underline-offset-2" href="/">
            Play today’s puzzle
          </Link>{" "}
          once on this device, then come back to turn this on.
        </p>
      </Section>
    );
  }

  const isOn = state.status === "on";
  const spinner = (
    <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" data-icon="inline-start" />
  );
  return (
    <Section>
      <RadioGroup
        aria-busy={busy}
        aria-label="Reminder time"
        className="grid-cols-3 gap-2"
        onValueChange={(value) => {
          // Ignored rather than disabled while saving, or arrow keys would lose their place.
          if (busy) return;
          const next = Number(value) as ReminderHour;
          setHour(next);
          if (isOn) void change(() => changeReminderHour(next));
        }}
        value={String(hour)}
      >
        {reminderHours.map((option) => (
          <Label
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-2 font-medium text-sm tabular-nums hover:border-border-strong has-[[data-state=checked]]:border-foreground has-[[data-state=checked]]:bg-inset"
            htmlFor={`reminder-${option}`}
            key={option}
          >
            <RadioGroupItem id={`reminder-${option}`} value={String(option)} />
            {clockLabel(option)}
          </Label>
        ))}
      </RadioGroup>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {isOn ? (
          <>
            <p className="flex items-center gap-1.5 text-sm text-success">
              <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
              On for this device{zoneNote(state.timeZone)}
            </p>
            <div className="flex gap-1.5">
              <Button
                disabled={busy}
                onClick={() =>
                  void change(async () => {
                    await sendTestReminder(state.subscriptionId);
                    return state;
                  }, "Test sent. It should appear in a moment.")
                }
                type="button"
                variant="outline"
              >
                Send a test
              </Button>
              <Button
                disabled={busy}
                onClick={() => void change(turnOffReminder)}
                type="button"
                variant="outline"
              >
                {busy ? spinner : null}
                Turn off
              </Button>
            </div>
          </>
        ) : (
          <Button
            className="w-full sm:w-auto"
            disabled={busy}
            onClick={() => void change(() => turnOnReminder(key, hour))}
            type="button"
          >
            {busy ? spinner : <BellRing aria-hidden className="h-4 w-4" data-icon="inline-start" />}
            Turn on
          </Button>
        )}
      </div>

      <p
        aria-live="polite"
        className={notice?.failed ? "text-destructive text-sm" : "text-muted-foreground text-sm"}
      >
        {notice?.text}
      </p>
    </Section>
  );
}

function Section({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-medium text-foreground text-sm">Notification on this device</h3>
        <p className="mt-0.5 text-muted-foreground text-sm">
          One nudge at the time you pick, only on days you haven’t played yet.
        </p>
      </div>
      {children}
    </div>
  );
}
