import { type ReactNode, useId } from "react";
import {
  BODY,
  emblemLines,
  FACET_TABLE,
  FACETS,
  LACE,
  LACE_DOTS,
  numberSize,
  ring,
  spark,
} from "@/lib/progression/art";
import { formatNumber } from "@/lib/progression/copy";
import type { Emblem } from "@/lib/progression/levels";
import type { Tier } from "@/lib/progression/types";

/**
 * Medals and rank emblems. They are always decoration beside a name, so they are
 * hidden from assistive tech. The outline, card and text colours come from the
 * `--medal-*` tokens, which each surface sets for itself.
 */

export const TIER_COLOR: Readonly<Record<Tier, { fill: string; ink: string }>> = {
  bronze: { fill: "#c77d48", ink: "#201b14" },
  silver: { fill: "#dcd8cf", ink: "#201b14" },
  gold: { fill: "#eab842", ink: "#201b14" },
  diamond: { fill: "#8ac7e0", ink: "#0f2430" },
  hidden: { fill: "#3a6ae0", ink: "#f7f4ee" },
  impossible: { fill: "#201b14", ink: "#f7f4ee" },
};

const GOLD = "#eab842";

function MedalNumber({ target, tier, fill }: { target: number; tier: Tier; fill: string }) {
  if (tier === "hidden") return null;
  const text = formatNumber(target);
  return (
    <text
      className="medal-number"
      dominantBaseline="central"
      fill={fill}
      fontSize={numberSize(text, tier)}
      textAnchor="middle"
      x="50"
      y="50.5"
    >
      {text}
    </text>
  );
}

function Engraving({ tier }: { tier: Tier }) {
  switch (tier) {
    case "bronze":
      return <path d="M26 20.5H74" stroke="#f3b27d" strokeLinecap="round" strokeWidth="4" />;
    case "silver":
      return (
        <path
          d="M22 31L50 15.5L78 31"
          fill="none"
          stroke="#eef2f8"
          strokeLinecap="round"
          strokeWidth="4"
        />
      );
    case "gold":
      return (
        <circle
          cx="50"
          cy="50"
          fill="none"
          r="30.5"
          stroke="#b57a06"
          strokeOpacity="0.5"
          strokeWidth="2"
        />
      );
    case "diamond":
      return (
        <>
          {FACETS.map(({ path, fill }) => (
            <path d={path} fill={fill} key={path} />
          ))}
          <path d={FACET_TABLE} fill="#c9f1fc" />
        </>
      );
    case "hidden":
      return <path d={spark(27)} fill={GOLD} stroke={GOLD} strokeWidth="3.8" />;
    case "impossible":
      return <Lace won={1} />;
  }
}

/** The line inside a nearly impossible medal. The gold part shows how far it has got. */
function Lace({ won }: { won: number }) {
  return (
    <>
      {won < 1 ? <path d={LACE} fill="none" stroke="#6e6a63" strokeWidth="1.1" /> : null}
      {won > 0 ? (
        <path
          className="medal-lace"
          d={LACE}
          fill="none"
          pathLength={1}
          stroke={GOLD}
          strokeDasharray={won < 1 ? `${won} 1` : undefined}
          strokeWidth="1.1"
        />
      ) : null}
      {LACE_DOTS.map(([x, y]) => (
        <circle
          cx={x.toFixed(2)}
          cy={y.toFixed(2)}
          fill={won < 1 ? "#8f8b84" : "#fff"}
          key={x}
          r="1.6"
        />
      ))}
    </>
  );
}

export interface MedalArtProps {
  tier: Tier;
  target: number;
  /** Earned, next on its ladder and part-filled, or still further off. */
  state: "earned" | "next" | "later";
  /** 0 to 1. Only drawn before a medal is earned. */
  progress?: number;
  /** Sets the size. */
  className?: string;
  /** Drawn above the body and below the number. */
  children?: ReactNode;
}

export function MedalArt({
  tier,
  target,
  state,
  progress = 0,
  className,
  children,
}: MedalArtProps) {
  const clip = useId();
  const { fill, ink } = TIER_COLOR[tier];
  const body = BODY[tier];

  const pending =
    tier === "impossible" ? (
      <>
        <path d={body} fill={fill} stroke="var(--medal-outline)" strokeWidth="2.5" />
        <Lace won={progress} />
        <MedalNumber fill="#8f8b84" target={target} tier={tier} />
      </>
    ) : (
      <>
        <path d={body} fill="var(--medal-card)" />
        {state === "next" && progress > 0 ? (
          <>
            <clipPath id={clip}>
              <path d={body} />
            </clipPath>
            <rect
              clipPath={`url(#${clip})`}
              fill={fill}
              height="100"
              opacity="0.6"
              width="100"
              x="0"
              y={91 - 82 * progress}
            />
          </>
        ) : null}
        <path
          d={body}
          fill="none"
          stroke="var(--medal-outline)"
          strokeDasharray="6 6"
          strokeOpacity="0.6"
          strokeWidth="3"
        />
        {tier === "hidden" ? (
          <path d={spark(20)} fill="var(--medal-outline)" opacity="0.5" />
        ) : (
          <MedalNumber
            fill={state === "next" ? "var(--medal-text)" : "var(--medal-muted)"}
            target={target}
            tier={tier}
          />
        )}
      </>
    );

  return (
    <svg aria-hidden="true" className={`medal-art ${className ?? ""}`} viewBox="0 0 100 100">
      {state === "earned" ? (
        <>
          <path
            d={body}
            fill="var(--medal-outline)"
            stroke="var(--medal-outline)"
            strokeWidth="9"
            transform="translate(0 6)"
          />
          <path
            d={body}
            fill="var(--medal-outline)"
            stroke="var(--medal-outline)"
            strokeWidth="9"
          />
          <path d={body} fill={fill} stroke={fill} strokeWidth="3.5" />
          <Engraving tier={tier} />
          {children}
          <MedalNumber fill={ink} target={target} tier={tier} />
        </>
      ) : (
        pending
      )}
    </svg>
  );
}

export interface RankEmblemProps {
  emblem: Emblem;
  reached?: boolean;
  /** Without its disc, for a screen that is already the disc's colour. */
  bare?: boolean;
  className?: string;
}

export function RankEmblem({ emblem, reached = true, bare = false, className }: RankEmblemProps) {
  const { points } = emblem;
  const radius = bare ? 45 : 30;
  const lines = emblemLines(emblem, radius);
  const total = lines.reduce((sum, { count }) => sum + count, 0);
  const many = points > 9;
  const lineWidth = total > 40 ? 0.9 : bare ? (many ? 1.6 : 2.2) : many ? 2 : 2.6;
  const dotRadius = points === 1 ? 9 : many ? 3.6 : bare ? 4.4 : 4.6;
  const dots = points === 1 ? ([[50, 50]] as const) : ring(points, radius);

  return (
    <svg aria-hidden="true" className={`medal-art ${className ?? ""}`} viewBox="0 0 100 100">
      {bare ? null : reached ? (
        <>
          <circle cx="50" cy="55" fill="#1e3f99" r="43" />
          <circle cx="50" cy="50" fill="#3a6ae0" r="43" />
        </>
      ) : (
        <circle
          cx="50"
          cy="50"
          fill="var(--medal-card)"
          r="43"
          stroke="var(--medal-outline)"
          strokeDasharray="6 6"
          strokeOpacity="0.5"
          strokeWidth="2.5"
        />
      )}
      {lines.map(({ step, count, path }) => (
        <path
          className="emblem-lines"
          d={path}
          fill="none"
          key={step}
          pathLength={count}
          stroke={reached ? "#fff" : "var(--medal-muted)"}
          strokeWidth={lineWidth}
        />
      ))}
      {dots.map(([x, y], index) => (
        <circle
          className="emblem-dot"
          cx={x.toFixed(2)}
          cy={y.toFixed(2)}
          fill={reached ? GOLD : "var(--medal-muted)"}
          key={`${x} ${y}`}
          r={dotRadius}
          style={{ ["--dot" as string]: index / points }}
        />
      ))}
    </svg>
  );
}
