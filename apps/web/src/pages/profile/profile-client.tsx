"use client";

import { format as formatDateFns } from "date-fns";
import { CalendarDays, ExternalLink, PenLine, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { LoadFailed } from "@/components/load-failed";
import { Standing, StandingPlaceholder } from "@/components/progression/standing";
import { TrackRecordCalendar } from "@/components/track-record-calendar-client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WordleStatsPanel } from "@/components/WordleStatsPanel";
import { useProgression } from "@/hooks/useProgression";
import { type AvatarPreferences, generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import type { TrackRecordDay, TrackRecordTotals } from "@/lib/game/track-record";
import { formatNumber } from "@/lib/progression/copy";
import { rankForLevel } from "@/lib/progression/levels";
import { profilePathForUsername } from "@/lib/ugc/slug";
import { ProfileMedals } from "./profile-medals-client";

interface PlayerStats {
  level: number;
  points: number;
  streak: number;
  maxStreak: number;
  totalGames: number;
  wins: number;
  lastPlayDate: string | null;
  streakFreezes: number;
  guessDistribution: number[];
  recentPlayDates: string[];
}

const NO_GAMES: PlayerStats = {
  level: 1,
  points: 0,
  streak: 0,
  maxStreak: 0,
  totalGames: 0,
  wins: 0,
  lastPlayDate: null,
  streakFreezes: 1,
  guessDistribution: [0, 0, 0],
  recentPlayDates: [],
};

interface TrackRecord {
  days: TrackRecordDay[];
  totals: TrackRecordTotals;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { credentials: "include", signal });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

/** The server has no stats at all for someone who hasn't finished a game. */
async function loadStats(signal: AbortSignal): Promise<PlayerStats> {
  const { stats } = await getJson<{ stats: Partial<PlayerStats> | null }>(
    "/api/user/stats",
    signal
  );
  const known = Object.entries(stats ?? {}).filter(([, value]) => value != null);
  return { ...NO_GAMES, ...Object.fromEntries(known) };
}

async function loadAvatar(signal: AbortSignal): Promise<AvatarPreferences> {
  const { user } = await getJson<{
    user: { avatarColorIndex?: number; avatarCustomInitials?: string };
  }>("/api/user/profile", signal);
  return { colorIndex: user.avatarColorIndex, customInitials: user.avatarCustomInitials };
}

/** Undefined while loading, null when it couldn't be loaded. */
type Loaded<T> = T | null | undefined;

/** Each part loads on its own, so a slow or failed one never holds up the rest. */
function usePlayerRecord() {
  const [stats, setStats] = useState<Loaded<PlayerStats>>();
  const [trackRecord, setTrackRecord] = useState<Loaded<TrackRecord>>();
  const [avatar, setAvatar] = useState<Loaded<AvatarPreferences>>();
  const [attempt, setAttempt] = useState(0);

  // A retry is what asks for another load.
  useEffect(() => {
    const request = new AbortController();
    const { signal } = request;
    function show<T>(load: Promise<T>, set: (value: T | null) => void) {
      load.then(set, (error: unknown) => {
        if (signal.aborted) return;
        console.error("[profile] Could not load:", error);
        set(null);
      });
    }
    show(loadStats(signal), setStats);
    show(getJson<TrackRecord>("/api/user/track-record", signal), setTrackRecord);
    show(loadAvatar(signal), setAvatar);
    return () => request.abort();
  }, [attempt]);

  return {
    stats,
    trackRecord,
    avatar,
    retry: () => {
      setStats(undefined);
      setTrackRecord(undefined);
      setAttempt((count) => count + 1);
    },
  };
}

interface Player {
  id: string;
  username: string;
  isGuest?: boolean;
}

export function Profile({ user }: { user: Player }) {
  const progression = useProgression(user.id);
  const { stats, trackRecord, avatar, retry } = usePlayerRecord();
  const levelUnknown = progression.status === "failed" && stats === null;
  return (
    <>
      <Identity avatar={avatar} lastPlayDate={stats?.lastPlayDate} user={user} />
      <Card className="divide-y divide-border overflow-hidden">
        {levelUnknown ? null : (
          <div className="p-5 sm:p-6">
            <ProfileStanding level={stats?.level} progression={progression} />
          </div>
        )}
        {stats === null ? (
          <LoadFailed className="px-5 py-4 sm:px-6" onRetry={retry}>
            Your numbers didn’t load.
          </LoadFailed>
        ) : (
          <Numbers stats={stats} />
        )}
      </Card>
      {trackRecord === null ? null : (
        <Card className="mt-6 p-5 sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-base text-foreground tracking-[-0.02em]">
              Track record
            </h2>
            <p className="text-muted-foreground text-xs">Daily puzzles, last 12 months</p>
          </div>
          {trackRecord ? (
            <TrackRecordCalendar days={trackRecord.days} totals={trackRecord.totals} />
          ) : (
            <Skeleton className="h-48" />
          )}
        </Card>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col p-5 sm:p-6">
          <h2 className="mb-5 font-semibold text-base text-foreground tracking-[-0.02em]">
            History
          </h2>
          <History onRetry={retry} stats={stats} />
        </Card>
        <ProfileMedals progression={progression} />
      </div>
      <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <Button asChild className="w-full sm:w-auto" size="lg">
          <Link href="/">Play today’s puzzle</Link>
        </Button>
        <Button asChild className="w-full sm:w-auto" size="lg" variant="ghost">
          <Link href="/leaderboard">See the leaderboard</Link>
        </Button>
      </div>
    </>
  );
}

function Identity({
  user: { username, isGuest },
  avatar,
  lastPlayDate,
}: {
  user: Player;
  avatar: Loaded<AvatarPreferences>;
  lastPlayDate: string | null | undefined;
}) {
  const { initials, ...colors } = generateAvatarProps(username, avatar ?? undefined);
  return (
    <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between md:mb-10">
      <div className="flex min-w-0 items-center gap-4 sm:gap-5">
        <Avatar className="h-16 w-16 shrink-0 sm:h-20 sm:w-20">
          <AvatarFallback
            className={`font-semibold text-2xl tracking-[-0.04em] sm:text-3xl ${getAvatarClassName({ initials, ...colors }, true)}`}
          >
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="eyebrow">Profile</p>
          <h1 className="mt-1 truncate font-semibold text-3xl text-foreground tracking-[-0.045em] sm:text-4xl">
            {username}
          </h1>
          <p className="mt-1.5 min-h-5 text-muted-foreground text-sm">
            {lastPlayDate
              ? `Last played ${formatDateFns(new Date(lastPlayDate), "MMM d, yyyy")}`
              : null}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* Guests have no public page. */}
        {isGuest ? null : (
          <Button asChild className="h-11 sm:h-8" size="sm" variant="outline">
            <Link href={profilePathForUsername(username)}>
              <ExternalLink aria-hidden className="h-4 w-4" data-icon="inline-start" />
              Public page
            </Link>
          </Button>
        )}
        <Button asChild className="h-11 sm:h-8" size="sm" variant="outline">
          <Link href="/studio">
            <PenLine aria-hidden className="h-4 w-4" data-icon="inline-start" />
            Studio
          </Link>
        </Button>
        <Button asChild className="h-11 sm:h-8" size="sm" variant="outline">
          <Link href="/settings">
            <Settings aria-hidden className="h-4 w-4" data-icon="inline-start" />
            Settings
          </Link>
        </Button>
      </div>
    </header>
  );
}

/** If XP can't be counted right now, the level the server last had still shows. */
function ProfileStanding({
  progression: { status, snapshot },
  level,
}: {
  progression: ReturnType<typeof useProgression>;
  level: number | undefined;
}) {
  if (snapshot) {
    const { rank, xp } = snapshot;
    return <Standing level={xp.level} progress={xp} rank={rank} />;
  }
  if (status === "loading" || level === undefined) return <StandingPlaceholder />;
  return <Standing level={level} progress={null} rank={rankForLevel(level)} />;
}

function Numbers({ stats }: { stats: PlayerStats | undefined }) {
  const numbers = [
    { label: "Points", value: stats && formatNumber(stats.points) },
    { label: "Played", value: stats && formatNumber(stats.totalGames) },
    { label: "Solved", value: stats && formatNumber(stats.wins) },
    { label: "Win rate", value: stats && `${winRate(stats)}%` },
    { label: "Streak", value: stats && formatNumber(stats.streak) },
    { label: "Best streak", value: stats && formatNumber(bestStreak(stats)) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-6">
      {numbers.map(({ label, value }) => (
        <div className="flex flex-col-reverse bg-card px-5 py-4" key={label}>
          <dt className="mt-1 text-muted-foreground text-xs">{label}</dt>
          <dd className="font-semibold text-2xl text-foreground tabular-nums tracking-[-0.04em]">
            {value ?? <Skeleton className="h-8 w-12" />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const winRate = ({ wins, totalGames }: PlayerStats) =>
  totalGames === 0 ? 0 : Math.round((wins / totalGames) * 100);

const bestStreak = ({ maxStreak, streak }: PlayerStats) => Math.max(maxStreak, streak);

function History({ stats, onRetry }: { stats: Loaded<PlayerStats>; onRetry: () => void }) {
  if (stats === undefined) return <Skeleton className="h-56" />;
  if (stats === null) {
    return <LoadFailed onRetry={onRetry}>Your past games didn’t load.</LoadFailed>;
  }
  if (stats.totalGames === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-border border-dashed px-6 py-10 text-center">
        <CalendarDays aria-hidden className="h-6 w-6 text-subtle" />
        <p className="mt-3 font-medium text-foreground text-sm">No games yet</p>
        <p className="mt-1 max-w-[16rem] text-balance text-muted-foreground text-xs leading-5">
          Your guess distribution and play calendar fill in as you solve.
        </p>
      </div>
    );
  }
  return (
    <WordleStatsPanel
      showTiles={false}
      stats={{
        played: stats.totalGames,
        winRate: winRate(stats),
        currentStreak: stats.streak,
        maxStreak: bestStreak(stats),
        guessDistribution: stats.guessDistribution,
        recentPlayDates: stats.recentPlayDates,
        streakFreezes: stats.streakFreezes,
      }}
    />
  );
}
