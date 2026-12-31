"use client";

import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import {
  Archive,
  Award,
  BookOpen,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  LogOut,
  Monitor,
  Moon,
  PenLine,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import { BrowserReminder } from "@/components/BrowserReminder";
import { RebuzzleMark } from "@/components/brand/RebuzzleLogo";
import { DeleteAccountCard } from "@/components/delete-account-card-client";
import { EmailNotificationForm } from "@/components/EmailNotificationForm";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { useTheme } from "@/components/ThemeProvider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { useProgression } from "@/hooks/useProgression";
import {
  type AppSettings,
  createDefaultAppSettings,
  readAppSettings,
  writeAppSettings,
} from "@/lib/app-settings";
import { generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import { useIsClient } from "@/lib/hooks/use-is-client";
import { playInterfaceSound } from "@/lib/interface-sounds";
import { formatNumber } from "@/lib/progression/copy";
import { profilePathForUsername } from "@/lib/ugc/slug";
import { cn } from "@/lib/utils";

const COLOR_MODES = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
] as const;

export default function YouClient() {
  const { user, userId, isAuthenticated, isGuest, refreshAuth } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      await refreshAuth();
    } finally {
      setSigningOut(false);
    }
  };
  const progression = useProgression(userId);
  const { theme, setTheme } = useTheme();
  const mounted = useIsClient();
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultAppSettings(false));
  const [hydrated, setHydrated] = useState(false);
  const [plusStatus, setPlusStatus] = useState<{
    hasPlus: boolean;
    linkedAccount: boolean;
  }>({ hasPlus: false, linkedAccount: false });

  if (mounted && !hydrated) {
    setSettings(readAppSettings(undefined, createDefaultAppSettings(theme === "dark")));
    setHydrated(true);
  }

  useEffect(() => {
    if (!userId) {
      setPlusStatus({ hasPlus: false, linkedAccount: false });
      return;
    }
    let cancelled = false;
    void fetch("/api/user/plus", { credentials: "include", cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasPlus?: boolean; linkedAccount?: boolean } | null) => {
        if (!cancelled && data) {
          setPlusStatus({
            hasPlus: Boolean(data.hasPlus),
            linkedAccount: Boolean(data.linkedAccount),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    const next = { ...readAppSettings(undefined, settings), ...patch };
    setSettings(next);
    if (!writeAppSettings(next)) toast({ title: "Settings changed for this tab only" });
  };

  const isMember = Boolean(isAuthenticated && user && !isGuest);
  const displayName = isMember ? user!.username : "Hello, curious mind.";
  const standing = progression.snapshot
    ? `${progression.snapshot.rank.name} · Level ${formatNumber(progression.snapshot.xp.level)}`
    : "Your daily aha club";
  const avatarProps = isMember ? generateAvatarProps(user!.username) : null;
  const colorMode = mounted ? (theme ?? "system") : "system";

  return (
    <Layout>
      <div className="mx-auto max-w-2xl space-y-8 px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          description="Your account, Rebuzzle Plus access, reminders, and preferences across Web and iOS."
          eyebrow="Account & Preferences"
          title="You."
        />

        {/* Identity & Account Card */}
        <section
          aria-label="Your account"
          className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
        >
          <div className="flex items-center justify-between gap-4 p-5">
            <div className="flex min-w-0 items-center gap-3.5">
              {avatarProps ? (
                <Avatar className="size-12 shrink-0">
                  <AvatarFallback
                    className={cn(
                      "font-semibold text-base tracking-[-0.03em]",
                      getAvatarClassName(avatarProps, true)
                    )}
                  >
                    {avatarProps.initials}
                  </AvatarFallback>
                </Avatar>
              ) : (
                <RebuzzleMark className="size-11 shrink-0" />
              )}
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-foreground text-lg">{displayName}</h2>
                <p className="text-muted-foreground text-xs" data-testid="youStanding">
                  {standing}
                </p>
              </div>
            </div>

            {isMember ? (
              <div className="flex shrink-0 items-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href="/profile">Profile</Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href={profilePathForUsername(user!.username)}>
                    <ExternalLink aria-hidden className="size-4" />
                    <span className="sr-only">Public creator profile</span>
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
            <span className="text-muted-foreground" data-testid="youIdentityStatus">
              Playing as{" "}
              <strong className="font-medium text-foreground">
                {isMember ? user!.username : userId ? "Guest" : "Visitor"}
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {isMember ? (
                <>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/settings">Password & settings</Link>
                  </Button>
                  <Button
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <LogOut aria-hidden className="mr-1.5 size-4" />
                    {signingOut ? "Signing out…" : "Sign out"}
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild size="sm">
                    <Link href="/signup">
                      {userId ? "Save journey with an account" : "Create account"}
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/login">Sign in</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Rebuzzle Plus Status */}
        <section
          aria-labelledby="you-plus-heading"
          className="rounded-xl border border-border bg-card p-5"
          data-testid="youPlusCard"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles aria-hidden className="size-4 text-warning" />
                <h2 className="font-semibold text-base text-foreground" id="you-plus-heading">
                  Rebuzzle Plus
                </h2>
              </div>
              <p className="mt-1 text-muted-foreground text-sm leading-relaxed">
                {plusStatus.hasPlus
                  ? "Active on your Rebuzzle account. Full puzzle archive and cloud-synced journal notes are unlocked across iOS and Web."
                  : "Everyone gets today’s daily puzzle, one free archive sample, private scratchpad thoughts, and local journal export. Unlock Plus on iOS while signed in to sync the full archive and journal to the web."}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 font-medium text-xs",
                plusStatus.hasPlus ? "bg-success/15 text-success" : "bg-inset text-muted-foreground"
              )}
            >
              {plusStatus.hasPlus ? "Active" : "Free"}
            </span>
          </div>
        </section>

        {/* Shortcuts */}
        <section aria-labelledby="you-shortcuts-heading" className="space-y-2.5">
          <h2 className="font-semibold text-foreground text-sm" id="you-shortcuts-heading">
            Explore Rebuzzle
          </h2>
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {[
              {
                href: "/archive",
                label: "Puzzle archive",
                caption: "Replay past daily clues with three fresh guesses",
                icon: Archive,
              },
              {
                href: "/journal",
                label: "Your aha collection",
                caption: "Study completed boards and save solving notes",
                icon: BookOpen,
              },
              {
                href: "/studio",
                label: "Rebuzzle Studio",
                caption: "Compose and publish your own visual rebus boards",
                icon: PenLine,
              },
              {
                href: "/achievements",
                label: "All medals & ranks",
                caption: "See every ladder, hidden riddle, and XP rule",
                icon: Award,
              },
              {
                href: "/how-it-works",
                label: "How to play",
                caption: "Rules, streak freezes, and daily tips",
                icon: CircleHelp,
              },
            ].map(({ href, label, caption, icon: Icon }) => (
              <Link
                className="focus-ring flex min-h-13 items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-inset/60"
                href={href}
                key={href}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon aria-hidden className="size-4 shrink-0 text-subtle" />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground text-sm">{label}</p>
                    <p className="truncate text-muted-foreground text-xs">{caption}</p>
                  </div>
                </div>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
              </Link>
            ))}
          </div>
        </section>

        {/* Make it yours */}
        <section aria-labelledby="you-prefs-heading" className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-foreground text-sm" id="you-prefs-heading">
              Make it yours
            </h2>
            <Link
              className="focus-ring inline-flex items-center gap-1 text-muted-foreground text-xs hover:text-foreground"
              href="/settings"
            >
              <Settings aria-hidden className="size-3.5" />
              All settings
            </Link>
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <p className="font-medium text-foreground text-sm">Appearance</p>
                <p className="text-muted-foreground text-xs">System follows your device.</p>
              </div>
              <RadioGroupPrimitive.Root
                aria-label="Appearance"
                className="inline-grid grid-cols-3 gap-1 rounded-lg border border-border bg-inset p-1"
                disabled={!mounted}
                onValueChange={(value) => {
                  setTheme(value);
                  if (value !== "system") updateSettings({ darkMode: value === "dark" });
                }}
                orientation="horizontal"
                value={colorMode}
              >
                {COLOR_MODES.map(({ value, label, icon: Icon }) => {
                  const selected = colorMode === value;
                  return (
                    <RadioGroupPrimitive.Item
                      className={cn(
                        "focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-2.5 font-medium text-xs transition-colors",
                        selected
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                      key={value}
                      value={value}
                    >
                      <Icon aria-hidden className="size-3.5" />
                      {label}
                    </RadioGroupPrimitive.Item>
                  );
                })}
              </RadioGroupPrimitive.Root>
            </div>

            <div className="flex items-center justify-between gap-4 p-4 sm:px-5">
              <div>
                <Label className="cursor-pointer text-sm" htmlFor="you-sound">
                  Game sounds
                </Label>
                <p className="text-muted-foreground text-xs">
                  Short audio cues for guesses, nudges, and solves.
                </p>
              </div>
              <Switch
                checked={settings.sound}
                id="you-sound"
                onCheckedChange={(checked) => {
                  updateSettings({ sound: checked });
                  void playInterfaceSound(checked ? "sound-on" : "sound-off", {
                    ignorePreference: true,
                  });
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-4 sm:px-5">
              <div>
                <Label className="cursor-pointer text-sm" htmlFor="you-haptics">
                  Haptic feedback
                </Label>
                <p className="text-muted-foreground text-xs">
                  Subtle taps on supported phones and touch devices.
                </p>
              </div>
              <Switch
                checked={settings.haptics}
                id="you-haptics"
                onCheckedChange={(checked) => updateSettings({ haptics: checked })}
              />
            </div>
          </div>
        </section>

        {/* Daily Reminder */}
        <section aria-labelledby="you-reminders-heading" className="space-y-2.5">
          <h2 className="font-semibold text-foreground text-sm" id="you-reminders-heading">
            Daily reminder
          </h2>
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            <div className="p-4 sm:p-5">
              <EmailNotificationForm />
            </div>
            <div className="p-4 empty:hidden sm:p-5">
              <BrowserReminder />
            </div>
          </div>
        </section>

        {/* Self-service Delete Account */}
        {isAuthenticated || userId ? (
          <section aria-labelledby="you-danger-heading" className="space-y-2.5">
            <h2 className="font-semibold text-foreground text-sm" id="you-danger-heading">
              Account data
            </h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <DeleteAccountCard />
            </div>
          </section>
        ) : null}
      </div>
    </Layout>
  );
}
