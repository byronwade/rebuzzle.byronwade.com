import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { formatNumber, fraction, goalLine } from "@/lib/progression/copy";
import type { Goal, MedalView } from "@/lib/progression/types";
import { MedalArt } from "./art";

const FRESH_SHOWN = 3;

/** An earned medal and what it was for. */
export function EarnedMedal({ medal, children }: { medal: MedalView; children?: ReactNode }) {
  const { tier, target, name, detail } = medal;
  return (
    <div className="flex items-center gap-3">
      <MedalArt className="size-12" state="earned" target={target} tier={tier} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-foreground">{name}</p>
        <p className="text-muted-foreground">{detail}</p>
        {children}
      </div>
    </div>
  );
}

/** Medals the player hasn't been shown yet, rarest first. */
export function FreshMedals({ medals }: { medals: readonly MedalView[] }) {
  const unlisted = medals.length - FRESH_SHOWN;
  return (
    <ul aria-label="New medals" className="space-y-3">
      {medals.slice(0, FRESH_SHOWN).map((medal) => (
        <li key={medal.id}>
          <EarnedMedal medal={medal} />
        </li>
      ))}
      {unlisted > 0 ? (
        <li className="pl-[60px] text-muted-foreground text-sm">+{formatNumber(unlisted)} more</li>
      ) : null}
    </ul>
  );
}

interface GoalLinkProps {
  goal: Goal;
  name?: string;
  /** On the medals page itself, where a plain link also moves the keyboard and screen reader. */
  onPage?: boolean;
}

/** A medal within reach, linked to the rest of its set. */
export function GoalLink({ goal, name = goal.name, onPage = false }: GoalLinkProps) {
  const { ladderId, tier, detail, value, target } = goal;
  const Anchor = onPage ? "a" : Link;
  return (
    <Anchor
      className="focus-ring group flex min-h-14 items-center gap-3 rounded-lg py-1 text-sm"
      href={onPage ? `#${ladderId}` : `/achievements#${ladderId}`}
    >
      <MedalArt
        className="size-12"
        progress={fraction(value, target)}
        state="next"
        target={target}
        tier={tier}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{name}</span>
        <span className="block text-muted-foreground">{detail}</span>
      </span>
      <span className="shrink-0 font-semibold text-foreground tabular-nums">
        {goalLine(value, target)}
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
      />
    </Anchor>
  );
}
