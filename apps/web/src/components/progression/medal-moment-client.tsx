"use client";

import "./medal-moment.css";

import { type MouseEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { buildBeatMeUrl } from "@/lib/game/share-challenge";
import { haptics } from "@/lib/haptics";
import { playInterfaceSound } from "@/lib/interface-sounds";
import { GLINTS } from "@/lib/progression/art";
import {
  besidesHero,
  formatNumber,
  fraction,
  goalLine,
  type Hero,
  levelLine,
  nextOnLadder,
  rankLine,
  shareText,
  TIER_NAME,
  xpGain,
} from "@/lib/progression/copy";
import type { ProgressionSnapshot } from "@/lib/progression/types";
import { MedalArt, RankEmblem } from "./art";
import { LevelBar } from "./level-bar";

export interface MedalMomentProps {
  hero: Hero;
  snapshot: ProgressionSnapshot;
  /** False after a miss: the same screen, without the sound and confetti. */
  celebrate: boolean;
  onClose: () => void;
}

type Field = "rank" | "gold" | "diamond" | "hidden" | "impossible";

interface Show {
  /** When each chime sounds, in milliseconds. The first is when the art lands. */
  chimes: readonly number[];
  confetti?: { at: number; colors: string[]; particleCount: number; ticks: number };
}

const SHOWS: Readonly<Record<Field, Show>> = {
  rank: { chimes: [620] },
  gold: { chimes: [420] },
  hidden: { chimes: [420] },
  diamond: {
    chimes: [420, 860],
    confetti: {
      at: 420,
      colors: ["#ffffff", "#8fdcf5", "#4fb2d6", "#264fc5"],
      particleCount: 60,
      ticks: 90,
    },
  },
  impossible: {
    chimes: [1500, 1760, 2020],
    confetti: { at: 1900, colors: ["#ffc73d", "#ffffff"], particleCount: 110, ticks: 115 },
  },
};

/** Up a major third, then a fifth. */
const PITCHES = [1, 1.26, 1.5];

/** Long enough that the second half of a double tap does nothing. */
const IGNORE_TAPS_MS = 300;

const ALSO_SHOWN = 3;

function fieldOf(hero: Hero): Field {
  if (hero.kind === "rank") return "rank";
  const { tier } = hero.medal;
  return tier === "bronze" || tier === "silver" ? "gold" : tier;
}

export default function MedalMoment({ hero, snapshot, celebrate, onClose }: MedalMomentProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const openedAt = useRef(0);
  const [still, setStill] = useState(false);
  const kindId = useId();
  const nameId = useId();
  const field = fieldOf(hero);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    heading.current?.focus({ preventScroll: true });
    openedAt.current = performance.now();
    const skip = () => {
      if (performance.now() - openedAt.current > IGNORE_TAPS_MS) setStill(true);
    };
    element.addEventListener("pointerdown", skip);
    element.addEventListener("keydown", skip);
    return () => {
      element.removeEventListener("pointerdown", skip);
      element.removeEventListener("keydown", skip);
    };
  }, []);

  useEffect(() => {
    if (!celebrate || still) return;
    const { chimes, confetti } = SHOWS[field];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Without movement the art is already there, so its sound doesn't wait.
    const lead = reducedMotion ? chimes[0]! : 0;
    const timers = chimes.map((at, index) =>
      window.setTimeout(() => {
        void playInterfaceSound("success", { playbackRate: PITCHES[index] });
        if (index === 0 || index === chimes.length - 1) haptics.success();
      }, at - lead)
    );

    let stopped = false;
    let clear = () => {};
    if (confetti && !reducedMotion && canvas.current) {
      const surface = canvas.current;
      const { at, ...burst } = confetti;
      timers.push(
        window.setTimeout(() => {
          void import("canvas-confetti")
            .then(({ default: library }) => {
              if (stopped) return;
              // The shared confetti canvas sits under a modal, so this has its own.
              const fire = library.create(surface, { resize: true });
              clear = () => fire.reset();
              void fire({ ...burst, origin: { y: 0.42 }, spread: 100, startVelocity: 34 });
            })
            .catch(() => {});
        }, at)
      );
    }
    return () => {
      stopped = true;
      for (const timer of timers) window.clearTimeout(timer);
      clear();
    };
  }, [celebrate, field, still]);

  const finish = ({ detail }: MouseEvent) => {
    // A key, a switch or a voice command makes a click with no detail, and always means it.
    if (detail === 0 || performance.now() - openedAt.current > IGNORE_TAPS_MS) {
      dialog.current?.close();
    }
  };

  return (
    <dialog
      aria-labelledby={`${kindId} ${nameId}`}
      className="moment"
      data-field={field}
      data-still={still || undefined}
      onClose={onClose}
      ref={dialog}
    >
      <div aria-hidden="true" className="moment-confetti">
        <canvas ref={canvas} />
      </div>
      <div className="moment-body">
        <div className="moment-inner">
          <p className="moment-kind" id={kindId}>
            {hero.kind === "rank" ? "New rank" : TIER_NAME[hero.medal.tier]}
          </p>
          <div aria-hidden="true" className="moment-art">
            {hero.kind === "rank" ? (
              <RankEmblem bare emblem={hero.rank.emblem} />
            ) : (
              <>
                {field === "impossible" ? null : <span className="moment-ring" />}
                <MedalArt state="earned" target={hero.medal.target} tier={hero.medal.tier}>
                  {field === "diamond"
                    ? GLINTS.map((path, index) => (
                        <path
                          className="moment-glint"
                          d={path}
                          fill="#fff"
                          key={path}
                          style={{ ["--glint" as string]: index }}
                        />
                      ))
                    : null}
                </MedalArt>
              </>
            )}
          </div>
          <h2 className="moment-name play-display" id={nameId} ref={heading} tabIndex={-1}>
            {hero.kind === "rank" ? hero.rank.name : hero.medal.name}
          </h2>
          {hero.kind === "rank" ? (
            <RankDetails snapshot={snapshot} />
          ) : (
            <MedalDetails medal={hero.medal} snapshot={snapshot} />
          )}
          <AlsoNew hero={hero} snapshot={snapshot} />
        </div>
      </div>
      <div className="moment-actions">
        <ShareButton hero={hero} snapshot={snapshot} />
        <button className="moment-key" onClick={finish} type="button">
          Continue
        </button>
      </div>
    </dialog>
  );
}

function RankDetails({ snapshot }: { snapshot: ProgressionSnapshot }) {
  const { xp, rank } = snapshot;
  return (
    <>
      <p className="moment-why">You reached level {formatNumber(xp.level)}.</p>
      <div className="moment-level tabular-nums">
        <LevelBar from={0} to={fraction(xp.intoLevel, xp.forLevel)} />
        <p>{levelLine(xp)}</p>
        <p>{rankLine(rank)}</p>
      </div>
    </>
  );
}

function MedalDetails({
  medal,
  snapshot,
}: {
  medal: Extract<Hero, { kind: "medal" }>["medal"];
  snapshot: ProgressionSnapshot;
}) {
  const next = nextOnLadder(snapshot, medal.id);
  return (
    <>
      <p className="moment-why">{medal.detail}</p>
      {medal.xp > 0 ? <p className="moment-gain tabular-nums">{xpGain(medal.xp)}</p> : null}
      {next ? (
        <div className="moment-more">
          <Row
            art={
              <MedalArt
                progress={fraction(next.value, next.target)}
                state="next"
                target={next.target}
                tier={next.tier}
              />
            }
            detail={next.detail}
            name={`Next: ${next.name}`}
          >
            <span className="tabular-nums">{goalLine(next.value, next.target)}</span>
          </Row>
        </div>
      ) : null}
    </>
  );
}

/** The rest of the news, so one big moment never hides a small one. */
function AlsoNew({ hero, snapshot }: { hero: Hero; snapshot: ProgressionSnapshot }) {
  const { rank, medals } = besidesHero(snapshot, hero);
  if (!rank && medals.length === 0) return null;
  const unlisted = medals.length - ALSO_SHOWN;
  return (
    <section className="moment-more">
      <h3>Also new</h3>
      <ul>
        {rank ? (
          <li>
            <Row
              art={<RankEmblem emblem={rank.emblem} />}
              detail={`Your new rank, at level ${formatNumber(snapshot.xp.level)}.`}
              name={rank.name}
            />
          </li>
        ) : null}
        {medals.slice(0, ALSO_SHOWN).map(({ id, name, detail, tier, target }) => (
          <li key={id}>
            <Row
              art={<MedalArt state="earned" target={target} tier={tier} />}
              detail={detail}
              name={name}
            />
          </li>
        ))}
      </ul>
      {unlisted > 0 ? <p className="moment-row">+{unlisted} more</p> : null}
    </section>
  );
}

function Row({
  art,
  name,
  detail,
  children,
}: {
  art: ReactNode;
  name: string;
  detail: string;
  children?: ReactNode;
}) {
  return (
    <div className="moment-row">
      {art}
      <div>
        <strong>{name}</strong>
        <p>{detail}</p>
      </div>
      {children}
    </div>
  );
}

function ShareButton({ hero, snapshot }: { hero: Hero; snapshot: ProgressionSnapshot }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  const share = async () => {
    const text = shareText(hero, snapshot);
    const url = buildBeatMeUrl(window.location.origin);
    haptics.tap();
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setResult("copied");
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) setResult("failed");
    }
  };

  return (
    <button
      aria-live="polite"
      className="moment-key"
      data-quiet=""
      onClick={() => void share()}
      type="button"
    >
      {result === "copied" ? "Copied" : result === "failed" ? "Try again" : "Share"}
    </button>
  );
}
