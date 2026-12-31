import { ChevronRight, Flame, Target, TrendingUp, Zap } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import Layout from "@/components/Layout";
import { PageHeader } from "@/components/PageHeader";
import { scoringConfig } from "@/lib/gameSettings";
import { usePageData } from "@/lib/page-data";
import { serializeJsonLd } from "@/lib/seo/json-ld";
import { generateItemListSchema } from "@/lib/seo/structured-data";
import type { leaderboardData } from "@/server/page-data";
import { Leaderboard } from "./leaderboard-client";

export default function LeaderboardPage() {
  const { board, players, you } = usePageData<Awaited<ReturnType<typeof leaderboardData>>>();
  return (
    <Layout>
      {players && players.length > 0 ? (
        <script
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(
              generateItemListSchema({
                items: players.map(({ id, name }) => ({ id, name })),
                name: "Rebuzzle Leaderboard",
                description: "Top players on Rebuzzle leaderboard",
                url: "/leaderboard",
              })
            ),
          }}
          type="application/ld+json"
        />
      ) : null}
      <div className="medals mx-auto max-w-2xl px-4 py-12 md:px-6 md:py-16">
        <PageHeader
          align="center"
          className="mb-6 md:mb-8"
          description="See who’s on top and how far off you are."
          title="Leaderboard."
        />
        <Leaderboard board={board} players={players} you={you} />
        <Scoring />
      </div>
    </Layout>
  );
}

const { accuracy, difficulty, hints, speedBonus, streak } = scoringConfig;

const SCORING_RULES = [
  {
    icon: Zap,
    title: "Speed",
    body: `Up to ${speedBonus.maxBonus} points more when you solve it in under two minutes.`,
  },
  {
    icon: Target,
    title: "Accuracy",
    body: `A wrong guess costs ${accuracy.penaltyPerAttempt} points, a hint ${hints.penaltyPerHint}.`,
  },
  {
    icon: Flame,
    title: "Streaks",
    body: `Each day of your streak adds ${streak.bonusPerDay} points, up to ${streak.maxBonus}.`,
  },
  {
    icon: TrendingUp,
    title: "Difficulty",
    body: `Harder puzzles are worth up to ${difficulty.maxBonus} points more.`,
  },
] as const;

function Scoring() {
  return (
    <section className="mt-14">
      <div className="mb-4 touch-targets flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h2 className="font-semibold text-base text-foreground tracking-[-0.02em]">
            How scoring works
          </h2>
          <p className="mt-0.5 text-muted-foreground text-sm">
            Four things move your points on every solve. Levels run on XP instead.
          </p>
        </div>
        <Link
          className="inline-flex shrink-0 items-center gap-0.5 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground"
          href="/achievements"
        >
          Medals and levels
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
        {SCORING_RULES.map(({ icon: Icon, title, body }) => (
          <div className="bg-card p-4" key={title}>
            <dt className="flex items-center gap-3 font-medium text-foreground text-sm">
              <Icon aria-hidden className="size-4 shrink-0 text-subtle" />
              {title}
            </dt>
            <dd className="mt-0.5 text-pretty pl-7 text-muted-foreground text-sm">{body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
