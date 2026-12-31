"use client";

import { Bell, BellRing, Check, Loader2, Mail, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { isEmailAddress, useEmailNotifications } from "@/hooks/useEmailNotifications";
import { useInAppNotifications } from "@/hooks/useInAppNotifications";
import { dailyReminderDialogBlurb, newPuzzleBlurb } from "@/lib/game/reminder-copy";
import { useIsClient } from "@/lib/hooks/use-is-client";
import { emailChoices, emailSendTime } from "@/lib/notifications/email-preference";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";

export function NotificationBadge({ className }: { className?: string }) {
  const { isAuthenticated } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const mounted = useIsClient();
  const [showEmailDialog, setShowEmailDialog] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);

  const {
    enabled: notificationsEnabled,
    requested,
    resetRequest,
    email: subscribedEmail,
    preference,
    accountEmail,
    isLoading: emailLoading,
    error: saveError,
    subscribe,
    unsubscribe,
  } = useEmailNotifications();
  const {
    notifications: inbox,
    unreadCount,
    refresh: refreshInbox,
    markRead,
  } = useInAppNotifications(isAuthenticated);

  useEffect(() => {
    if (isOpen && isAuthenticated) {
      void refreshInbox();
    }
  }, [isOpen, isAuthenticated, refreshInbox]);

  const handleEnableClick = () => {
    if (emailLoading) return;
    if (accountEmail) void subscribe(accountEmail);
    else setShowEmailDialog(true);
  };

  const closeEmailDialog = () => {
    setShowEmailDialog(false);
    setGuestEmail("");
    setEmailError(null);
  };

  const handleEmailSubmit = async () => {
    if (emailLoading) return;
    if (!isEmailAddress(guestEmail)) {
      setEmailError("Enter an email address, like you@example.com.");
      return;
    }
    setEmailError(null);
    if (await subscribe(guestEmail.trim())) {
      closeEmailDialog();
      setIsOpen(true);
    }
  };

  const getBellIcon = () => {
    if (emailLoading) {
      return (
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-border border-t-primary" />
      );
    }

    if (notificationsEnabled) {
      return <BellRing className="h-5 w-5" />;
    }

    return <Bell className="h-5 w-5" />;
  };

  const getBellTooltip = () => {
    if (!mounted) {
      return "Notifications";
    }
    if (unreadCount > 0) {
      return `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`;
    }
    if (notificationsEnabled) {
      return "Notifications · email reminders on";
    }
    return "Notifications · get email reminders";
  };

  if (!mounted) {
    return (
      <Button
        aria-label="Email Reminders"
        className={cn("relative", className)}
        size="icon"
        variant="ghost"
      >
        <Bell className="h-5 w-5" data-icon="inline-start" />
      </Button>
    );
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Popover onOpenChange={setIsOpen} open={isOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                aria-label={getBellTooltip()}
                className={cn(
                  "relative h-9 w-9 rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2",
                  "text-muted-foreground hover:bg-muted hover:text-foreground",
                  emailLoading && "cursor-not-allowed opacity-50",
                  className
                )}
                disabled={emailLoading}
                size="icon"
                variant="ghost"
              >
                {getBellIcon()}
                {unreadCount > 0 ? (
                  <span className="-top-0.5 -right-0.5 absolute h-1.5 w-1.5 rounded-full bg-foreground/70" />
                ) : null}
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>{getBellTooltip()}</TooltipContent>
        </Tooltip>
        <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
          <div className="border-border border-b px-4 py-3">
            <h3 className="font-medium text-sm">Inbox</h3>
            <p className="mt-0.5 text-muted-foreground text-xs">{newPuzzleBlurb()}</p>
          </div>

          {isAuthenticated && (
            <div className="max-h-48 overflow-y-auto border-border border-b">
              {inbox.length === 0 ? (
                <p className="px-4 py-4 text-muted-foreground text-xs">Nothing new.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {inbox.map((item) => (
                    <li key={item.id}>
                      <button
                        className="flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                        onClick={() => {
                          void markRead(item.id);
                          if (item.link) {
                            window.location.href = item.link;
                          }
                        }}
                        type="button"
                      >
                        <span className="font-medium text-foreground text-xs">{item.title}</span>
                        <span className="line-clamp-2 text-muted-foreground text-xs">
                          {item.message}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="p-4">
            {requested ? (
              <div className="space-y-3">
                <p className="text-sm" role="status">
                  Request received. Log in with that email to change existing reminders.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild className="px-2" size="lg">
                    <Link href="/login" onClick={() => setIsOpen(false)}>
                      Log in
                    </Link>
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
            ) : notificationsEnabled ? (
              <>
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                    <Check className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm">
                      Email on: {emailChoices[preference].title}
                    </p>
                    <p className="break-words text-muted-foreground text-xs">
                      Around {emailSendTime(preference)}
                      {subscribedEmail ? ` · ${subscribedEmail}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  className="w-full"
                  disabled={emailLoading}
                  onClick={() => void unsubscribe()}
                  size="sm"
                  variant="outline"
                >
                  {emailLoading ? (
                    <Loader2
                      aria-hidden
                      className="h-4 w-4 motion-safe:animate-spin"
                      data-icon="inline-start"
                    />
                  ) : (
                    <Bell aria-hidden className="h-4 w-4" data-icon="inline-start" />
                  )}
                  Turn off email
                </Button>
              </>
            ) : (
              <>
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                    <Sparkles className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm">{emailChoices[preference].title} by email</p>
                    <p className="text-muted-foreground text-xs">
                      Around {emailSendTime(preference)}. {emailChoices[preference].note}
                    </p>
                  </div>
                </div>
                <Button
                  className="w-full"
                  disabled={emailLoading}
                  onClick={handleEnableClick}
                  size="sm"
                >
                  {emailLoading ? (
                    <Loader2
                      aria-hidden
                      className="h-4 w-4 motion-safe:animate-spin"
                      data-icon="inline-start"
                    />
                  ) : (
                    <Mail aria-hidden className="h-4 w-4" data-icon="inline-start" />
                  )}
                  Email me
                </Button>
                {!isAuthenticated && (
                  <p className="mt-3 text-center text-muted-foreground text-xs">
                    Or{" "}
                    <Link
                      className="font-medium text-primary hover:underline"
                      href="/signup"
                      onClick={() => setIsOpen(false)}
                    >
                      create an account
                    </Link>
                  </p>
                )}
              </>
            )}
            {saveError && !showEmailDialog ? (
              <p className="mt-3 text-destructive text-xs" role="alert">
                {saveError}
              </p>
            ) : null}
            <Link
              className="mt-2 flex min-h-11 items-center justify-center text-link text-xs underline-offset-2 hover:underline"
              href="/settings#reminders"
              onClick={() => setIsOpen(false)}
            >
              All reminder options
            </Link>
          </div>
        </PopoverContent>
      </Popover>

      {/* Players without an account address type one here */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) closeEmailDialog();
        }}
        open={showEmailDialog}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{emailChoices[preference].title} by email</DialogTitle>
            <DialogDescription>
              {dailyReminderDialogBlurb(emailSendTime(preference))}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleEmailSubmit();
            }}
          >
            <div className="space-y-2 py-2">
              <Label htmlFor="guest-email">Email address</Label>
              <Input
                aria-describedby={emailError || saveError ? "guest-email-error" : undefined}
                aria-invalid={Boolean(emailError)}
                autoComplete="email"
                autoFocus
                disabled={emailLoading}
                id="guest-email"
                inputMode="email"
                name="email"
                onChange={(event) => {
                  setGuestEmail(event.target.value);
                  setEmailError(null);
                }}
                placeholder="you@example.com…"
                spellCheck={false}
                type="email"
                value={guestEmail}
              />
              {emailError || saveError ? (
                <p className="text-destructive text-sm" id="guest-email-error" role="alert">
                  {emailError ?? saveError}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                disabled={emailLoading}
                onClick={closeEmailDialog}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button disabled={emailLoading} type="submit">
                {emailLoading ? (
                  <Loader2
                    aria-hidden
                    className="h-4 w-4 motion-safe:animate-spin"
                    data-icon="inline-start"
                  />
                ) : (
                  <Mail aria-hidden className="h-4 w-4" data-icon="inline-start" />
                )}
                Email me
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
