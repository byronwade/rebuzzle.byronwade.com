"use client";

import { ChevronRight } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import { LoadFailed } from "@/components/load-failed";
import { EarnedOn } from "@/components/progression/earned-on-client";
import { EarnedMedal, GoalLink } from "@/components/progression/medal-rows";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { useProgression } from "@/hooks/useProgression";
import { recentMedals } from "@/lib/progression/copy";
import type { ProgressionSnapshot } from "@/lib/progression/types";

const RECENT_SHOWN = 4;

/** A player's latest medals and the one they are closest to. */
export function ProfileMedals({ progression }: { progression: ReturnType<typeof useProgression> }) {
  const { status, snapshot, retry } = progression;
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-base text-foreground tracking-[-0.02em]">
          Medals
          {snapshot ? (
            <span className="ml-2 font-normal text-muted-foreground text-sm tabular-nums">
              {snapshot.counts.earned} of {snapshot.counts.total}
            </span>
          ) : null}
        </h2>
        <Link
          className="focus-ring -my-2.5 -mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-md px-2 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground"
          href="/achievements"
        >
          See all<span className="sr-only"> medals</span>
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
      {snapshot ? <Medals snapshot={snapshot} /> : null}
      {status === "loading" ? <Placeholder /> : null}
      {status === "failed" ? (
        <LoadFailed onRetry={retry}>Your medals are safe, but they didn’t load.</LoadFailed>
      ) : null}
    </Card>
  );
}

function Medals({ snapshot }: { snapshot: ProgressionSnapshot }) {
  const recent = recentMedals(snapshot, RECENT_SHOWN);
  const goals = snapshot.next.slice(0, recent.length > 0 ? 1 : 3);
  return (
    <>
      {recent.length > 0 ? (
        <ul aria-label="Latest medals" className="space-y-3">
          {recent.map((medal) => (
            <li key={medal.id}>
              <EarnedMedal medal={medal}>
                {medal.earnedAt ? (
                  <p className="text-muted-foreground tabular-nums">
                    <EarnedOn at={medal.earnedAt} />
                  </p>
                ) : null}
              </EarnedMedal>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-pretty text-muted-foreground text-sm">
          No medals yet. These are the closest.
        </p>
      )}
      {goals.length > 0 ? (
        <div className={recent.length > 0 ? "mt-4 border-border/70 border-t pt-3" : "mt-2"}>
          {recent.length > 0 ? (
            <h3 className="font-semibold text-foreground text-sm">Closest now</h3>
          ) : null}
          <ul>
            {goals.map((goal) => (
              <li key={goal.id}>
                <GoalLink goal={goal} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

function Placeholder() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {Array.from({ length: RECENT_SHOWN }, (_, row) => (
        <div className="flex h-[60px] items-center gap-3" key={row}>
          <Skeleton className="size-12 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3.5 w-48 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
