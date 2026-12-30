"use client";

import {
  Archive,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronRight,
  Flag,
  Flame,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { useAuth } from "@/components/AuthProvider";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { ContentPageSkeleton } from "@/components/page-skeletons";
import { GoalLink } from "@/components/progression/medal-rows";
import { KeepMedals, RankCard, StartCard } from "@/components/progression/rank-card-client";
import { TrackRecordCalendar } from "@/components/track-record-calendar-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateKey } from "@/lib/game/daily-lock";
import type { TrackRecordDay, TrackRecordTotals } from "@/lib/game/track-record";
import { publishPlayerStats } from "@/lib/player-hud";
import { formatNumber } from "@/lib/progression/copy";
import { rankForLevel } from "@/lib/progression/levels";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { cn } from "@/lib/utils";

interface JourneySummary {
  totalXP: number;
  level: number;
  xpIntoLevel: number;
  finishes: number;
  solves: number;
  firstGuessSolves: number;
  unassistedSolves: number;
  completedThisWeek: number;
}

interface JourneyProgressPayload {
  asOfPuzzleDate: string;
  currentWeekStart: string;
  currentWeekEnd: string;
  summary: JourneySummary;
  weeklyTrailReward?: {
    weekStart: string;
    bonusXP: number;
    earned: boolean;
  };
  progression: ProgressionSnapshot;
}

interface PlayerStatsPayload {
  streak: number;
  maxStreak: number;
  totalGames: number;
  wins: number;
  noHintStreak?: number;
  streakFreezes: number;
  guessDistribution: number[];
  recentPlayDates: string[];
}

interface TrackRecordPayload {
  days: TrackRecordDay[];
  totals: TrackRecordTotals;
}

const DEFAULT_STATS: PlayerStatsPayload = {
  streak: 0,
  maxStreak: 0,
  totalGames: 0,
  wins: 0,
  noHintStreak: 0,
  streakFreezes: 1,
  guessDistribution: [0, 0, 0],
  recentPlayDates: [],
};

export default function JourneyClient() {
  const { userId, isGuest, isLoading: authLoading } = useAuth();
  const [journey, setJourney] = useState<JourneyProgressPayload | null | undefined>(undefined);
  const [stats, setStats] = useState<PlayerStatsPayload>(DEFAULT_STATS);
  const [trackRecord, setTrackRecord] = useState<TrackRecordPayload | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  const loadJourney = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId) {
        setJourney(null);
        setTrackRecord(null);
        return;
      }
      setLoading(true);
      try {
        const [progressRes, statsRes, trackRes] = await Promise.all([
          fetch("/api/user/progress", { credentials: "include", cache: "no-store", signal }),
          fetch("/api/user/stats", { credentials: "include", cache: "no-store", signal }),
          fetch("/api/user/track-record", { credentials: "include", cache: "no-store", signal }),
        ]);

        if (progressRes.ok) {
          const json = (await progressRes.json()) as JourneyProgressPayload;
          if (!signal?.aborted && json.progression) {
            setJourney(json);
            publishPlayerStats({
              level: json.progression.xp.level,
              xp: json.progression.xp.total,
            });
          }
        } else if (!signal?.aborted) {
          setJourney(null);
        }

        if (statsRes.ok) {
          const json = (await statsRes.json()) as { stats?: Partial<PlayerStatsPayload> | null };
          if (!signal?.aborted && json.stats) {
            setStats({
              ...DEFAULT_STATS,
              ...Object.fromEntries(
                Object.entries(json.stats).filter(
                  ([, value]) => value !== undefined && value !== null
                )
              ),
            });
          }
        }

        if (trackRes.ok) {
          const json = (await trackRes.json()) as TrackRecordPayload;
          if (!signal?.aborted && Array.isArray(json.days)) {
            setTrackRecord(json);
          }
        } else if (!signal?.aborted) {
          setTrackRecord(null);
        }
      } catch {
        if (!signal?.aborted) {
          setJourney((prev) => prev ?? null);
          setTrackRecord((prev) => prev ?? null);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    void loadJourney(controller.signal);
    return () => controller.abort();
  }, [authLoading, loadJourney]);

  if (authLoading || (userId && journey === undefined)) {
    return (
      <Layout>
        <ContentPageSkeleton />
      </Layout>
    );
  }

  const progression = journey?.progression ?? null;
  const summary = journey?.summary ?? null;
  const weeklyDays = Math.min(summary?.completedThisWeek ?? 0, 3);
  const weekRange =
    journey?.currentWeekStart && journey?.currentWeekEnd
      ? `${formatDateKey(journey.currentWeekStart, { month: "short", day: "numeric" })} – ${formatDateKey(journey.currentWeekEnd, { month: "short", day: "numeric" })}`
      : null;
  const bonusXP = journey?.weeklyTrailReward?.bonusXP ?? 50;
  const bonusEarned = Boolean(journey?.weeklyTrailReward?.earned || weeklyDays >= 3);
  const bestStreak = Math.max(stats.maxStreak, stats.streak);
  const distribution =
    Array.isArray(stats.guessDistribution) && stats.guessDistribution.length >= 3
      ? stats.guessDistribution.slice(0, 3)
      : [0, 0, 0];
  const maxBucket = Math.max(1, ...distribution);
  const totalWins = Math.max(summary?.solves ?? 0, stats.wins);
  const totalFinishes = Math.max(summary?.finishes ?? 0, stats.totalGames);
  const winRate = totalFinishes > 0 ? Math.round((totalWins / totalFinishes) * 100) : 0;

  return (
    <Layout>
      <div className="medals mx-auto max-w-4xl space-y-8 px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          description="Your rank, daily streak, weekly trail, medals, journal, and archive in one place."
          eyebrow="Progression"
          title="Journey."
        />

        {/* Rank or Start */}
        <div className="space-y-3">
          {progression ? (
            <RankCard snapshot={progression} />
          ) : userId ? (
            <div
              className="rounded-xl border border-border bg-card p-5 sm:flex sm:items-center sm:justify-between"
              data-testid="journeyUnavailable"
            >
              <div>
                <h2 className="font-semibold text-base text-foreground">
                  Your Journey didn’t load
                </h2>
                <p className="mt-1 text-muted-foreground text-sm">
                  Your progress is safe. Reconnect and refresh whenever you’re ready.
                </p>
              </div>
              <Button
                className="mt-3 sm:mt-0"
                disabled={loading}
                onClick={() => void loadJourney()}
                size="sm"
                type="button"
                variant="outline"
              >
                <RefreshCw aria-hidden className={cn("mr-1.5 size-4", loading && "animate-spin")} />
                Try again
              </Button>
            </div>
          ) : (
            <StartCard rank={rankForLevel(1)} />
          )}

          {isGuest && (progression?.xp.total ?? 0) > 0 ? <KeepMedals /> : null}
        </div>

        {/* Daily Streak & Weekly Trail */}
        <div className="grid gap-4 md:grid-cols-2">
          <section
            aria-labelledby="daily-streak-heading"
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            data-testid="dailyStreakCard"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Daily streak</p>
                <h2
                  className="mt-1.5 flex items-baseline gap-2 font-semibold text-3xl text-foreground tabular-nums tracking-[-0.04em]"
                  id="daily-streak-heading"
                >
                  <span>{formatNumber(stats.streak)}</span>
                  <span className="font-normal text-base text-muted-foreground tracking-normal">
                    {stats.streak === 1 ? "day" : "days"}
                  </span>
                </h2>
                <p className="mt-1 text-muted-foreground text-sm">
                  {stats.streak > 0
                    ? "Keep showing up — finishing today’s board protects your momentum."
                    : "Solve or finish today’s daily puzzle to light your streak."}
                </p>
              </div>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-warning/30 bg-warning/10 text-warning">
                <Flame aria-hidden className="size-6" />
              </span>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-border/70 border-t pt-3.5 text-xs">
              <span className="text-muted-foreground tabular-nums">
                Best streak:{" "}
                <strong className="font-semibold text-foreground">
                  {formatNumber(bestStreak)}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                <ShieldCheck aria-hidden className="size-3.5 text-subtle" />
                {stats.streakFreezes} streak {stats.streakFreezes === 1 ? "freeze" : "freezes"}
              </span>
            </div>
          </section>

          <section
            aria-labelledby="weekly-trail-heading"
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            data-testid="weeklyTrailCard"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="eyebrow" id="weekly-trail-heading">
                  The weekly trail
                </p>
                <span className="font-mono font-semibold text-foreground text-xs tabular-nums">
                  {weeklyDays}/3
                </span>
              </div>
              {weekRange ? (
                <p className="mt-1 text-muted-foreground text-xs">Week of {weekRange}</p>
              ) : null}
              <p className="mt-2 font-semibold text-foreground text-xl tracking-[-0.03em]">
                {weeklyDays >= 3 ? "Three days. Trail complete." : "A little further every day."}
              </p>
              <p
                className={cn(
                  "mt-1 font-medium text-xs",
                  bonusEarned ? "text-success" : "text-muted-foreground"
                )}
                data-testid="weeklyTrailReward"
              >
                {bonusEarned
                  ? `+${bonusXP} XP earned this week`
                  : `Finish 3 puzzle days this week (Mon–Sun) to earn +${bonusXP} XP.`}
              </p>
            </div>

            <div
              aria-label={`${weeklyDays} of 3 puzzle days completed this week`}
              className="mt-5 flex items-center justify-between gap-2"
              data-testid="weeklyTrailProgress"
              role="group"
            >
              {[0, 1, 2].map((day) => {
                const completed = day < weeklyDays;
                const current = day === weeklyDays;
                return (
                  <div className="flex flex-1 items-center gap-2" key={day}>
                    <div className="flex flex-col items-center gap-1.5">
                      <span
                        className={cn(
                          "flex size-10 items-center justify-center rounded-full border font-mono text-xs transition-colors",
                          completed
                            ? "border-success bg-success text-background"
                            : current
                              ? "border-brand bg-brand/10 text-brand"
                              : "border-border bg-inset text-muted-foreground"
                        )}
                      >
                        {completed ? (
                          <Check aria-hidden className="size-4" strokeWidth={2.5} />
                        ) : (
                          <Flag aria-hidden className="size-4" />
                        )}
                      </span>
                      <span className="font-medium text-[11px] text-muted-foreground">
                        Day {day + 1}
                      </span>
                    </div>
                    {day < 2 ? (
                      <span
                        aria-hidden
                        className={cn(
                          "mb-5 h-0.5 flex-1 rounded-full",
                          day < weeklyDays - 1 ? "bg-success" : "bg-border"
                        )}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Closest Medals */}
        {progression && progression.next.length > 0 ? (
          <section aria-labelledby="journey-closest-heading" className="space-y-3">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-semibold text-base text-foreground" id="journey-closest-heading">
                Closest medals
              </h2>
              <Link
                className="focus-ring text-muted-foreground text-xs underline-offset-4 hover:text-foreground hover:underline"
                href="/achievements"
              >
                See all
              </Link>
            </div>
            <ul className="divide-y divide-border/70 rounded-xl border border-border bg-card px-4">
              {progression.next.slice(0, 3).map((goal) => (
                <li className="py-1.5" key={goal.id}>
                  <GoalLink goal={goal} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Integrated Navigation Sheet: Medals, Ranks, Journal, Archive */}
        <section aria-label="Journey destinations">
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            <Link
              className="focus-ring flex min-h-14 items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-inset/60 sm:px-5"
              data-testid="openJournal"
              href="/journal"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-inset text-foreground">
                  <BookOpen aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-foreground text-sm">Your aha collection</p>
                  <p className="truncate text-muted-foreground text-xs">
                    Revisit completed puzzles and keep personal solving notes.
                  </p>
                </div>
              </div>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
            </Link>

            <Link
              className="focus-ring flex min-h-14 items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-inset/60 sm:px-5"
              data-testid="openArchive"
              href="/archive"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-inset text-foreground">
                  <Archive aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-foreground text-sm">Puzzle archive</p>
                  <p className="truncate text-muted-foreground text-xs">
                    Unscored three-guess practice on past daily boards.
                  </p>
                </div>
              </div>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
            </Link>

            <Link
              className="focus-ring flex min-h-14 items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-inset/60 sm:px-5"
              data-testid="openMedals"
              href="/achievements"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-inset text-foreground">
                  <Award aria-hidden className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-foreground text-sm">All medals</p>
                  <p className="truncate text-muted-foreground text-xs">
                    Every ladder, hidden riddle, and vault challenge.
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {progression ? (
                  <span className="font-mono text-muted-foreground text-xs tabular-nums">
                    {formatNumber(progression.counts.earned)} of{" "}
                    {formatNumber(progression.counts.total)}
                  </span>
                ) : null}
                <ChevronRight aria-hidden className="size-4 text-subtle" />
              </div>
            </Link>

            <Link
              className="focus-ring flex min-h-14 items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-inset/60 sm:px-5"
              data-testid="openRanks"
              href="/achievements#ranks"
            >
              <div className="min-w-0 pl-12">
                <p className="font-medium text-foreground text-sm">Ranks and how XP works</p>
                <p className="truncate text-muted-foreground text-xs">
                  Level thresholds and every way a round earns XP.
                </p>
              </div>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-subtle" />
            </Link>
          </div>
        </section>

        {/* Story So Far & 1-3 Guess Distribution */}
        <div className="grid gap-4 md:grid-cols-2">
          <section
            aria-labelledby="story-heading"
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="border-border/70 border-b px-5 py-3.5">
              <h2 className="font-semibold text-foreground text-sm" id="story-heading">
                Your story so far
              </h2>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-border">
              {[
                { label: "Finished", value: formatNumber(totalFinishes) },
                { label: "Solved", value: formatNumber(totalWins) },
                {
                  label: "First guess",
                  value: formatNumber(summary?.firstGuessSolves ?? distribution[0] ?? 0),
                },
                { label: "Solve rate", value: `${winRate}%` },
              ].map((item) => (
                <div className="bg-card px-5 py-4" key={item.label}>
                  <dd className="font-semibold text-2xl text-foreground tabular-nums tracking-[-0.04em]">
                    {item.value}
                  </dd>
                  <dt className="mt-0.5 text-muted-foreground text-xs">{item.label}</dt>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="distribution-heading"
            className="flex flex-col justify-between rounded-xl border border-border bg-card p-5"
            data-testid="journeyGuessDistribution"
          >
            <div>
              <h2 className="font-semibold text-foreground text-sm" id="distribution-heading">
                How you find the answer
              </h2>
              <p className="mt-0.5 text-muted-foreground text-xs">
                Scored daily solves by guess count
              </p>
              <div className="mt-4 space-y-2.5">
                {[1, 2, 3].map((guessCount, idx) => {
                  const count = distribution[idx] ?? 0;
                  const pct = Math.round((count / maxBucket) * 100);
                  return (
                    <div className="flex items-center gap-3 text-xs" key={guessCount}>
                      <span className="w-14 shrink-0 font-medium text-muted-foreground">
                        {guessCount} {guessCount === 1 ? "guess" : "guesses"}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-inset">
                        <div
                          className="h-full rounded-full bg-foreground transition-[width]"
                          style={{ width: `${count > 0 ? Math.max(pct, 6) : 0}%` }}
                        />
                      </div>
                      <span className="w-8 shrink-0 text-right font-mono text-foreground tabular-nums">
                        {formatNumber(count)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="mt-4 text-muted-foreground text-xs">
              Without hints:{" "}
              <strong className="font-mono font-semibold text-foreground tabular-nums">
                {formatNumber(summary?.unassistedSolves ?? 0)}
              </strong>
            </p>
          </section>
        </div>

        {/* 12-Month Track Record */}
        {userId ? (
          <section
            aria-labelledby="track-record-heading"
            className="rounded-xl border border-border bg-card p-5 sm:p-6"
            data-testid="journeyTrackRecord"
          >
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                className="font-semibold text-base text-foreground tracking-[-0.02em]"
                id="track-record-heading"
              >
                Track record
              </h2>
              <p className="text-muted-foreground text-xs">Daily puzzles · last 12 months</p>
            </div>
            {trackRecord === undefined ? (
              <Skeleton className="h-44" />
            ) : trackRecord ? (
              <TrackRecordCalendar days={trackRecord.days} totals={trackRecord.totals} />
            ) : (
              <p className="text-muted-foreground text-sm">
                Complete today’s puzzle to begin your 12-month play calendar.
              </p>
            )}
          </section>
        ) : null}

        <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-inset/60 px-5 py-4 sm:flex-row">
          <p className="text-muted-foreground text-xs">
            {isGuest || !userId
              ? "Guest progress stays on this browser until you create a free Rebuzzle account."
              : "Your Journey, medals, and track record sync automatically with your Rebuzzle account."}
          </p>
          <Button asChild className="w-full shrink-0 sm:w-auto" size="sm">
            <Link href="/">
              Play today’s puzzle
              <ArrowRight aria-hidden className="ml-1.5 size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </Layout>
  );
}
