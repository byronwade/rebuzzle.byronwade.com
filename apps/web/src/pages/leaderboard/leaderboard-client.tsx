"use client";

import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { useNavigate } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { useEffect, useTransition } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { LoadFailed } from "@/components/load-failed";
import { RankEmblem, TIER_COLOR } from "@/components/progression/art";
import { analyticsEvents, trackEvent } from "@/lib/analytics";
import {
  BOARDS,
  type BoardId,
  type BoardPlayer,
  boardFigure,
  boardFrom,
  boardUnit,
  type OwnStanding,
  ownPlace,
} from "@/lib/leaderboard";
import { usePathname, useRouter, useSearchParams } from "@/lib/navigation";
import { formatNumber } from "@/lib/progression/copy";
import { rankForLevel } from "@/lib/progression/levels";
import { cn } from "@/lib/utils";

interface LeaderboardProps {
  board: BoardId;
  /** Null when the list didn't load. */
  players: readonly BoardPlayer[] | null;
  /** The signed-in player. Null for a visitor. */
  you: OwnStanding | null;
}

export function Leaderboard({ board, players, you }: LeaderboardProps) {
  const navigate = useNavigate();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [retrying, startRetry] = useTransition();
  // The address changes the moment a list is picked. The old list stays until the new one is here.
  const picked = pathname === "/leaderboard" ? boardFrom(search.get("list")) : board;
  const waiting = picked !== board;

  useEffect(() => {
    trackEvent(analyticsEvents.LEADERBOARD_VIEW, { timeframe: board });
  }, [board]);

  const pick = (list: BoardId) =>
    void navigate({
      to: "/leaderboard",
      search: list === "allTime" ? {} : { list },
      replace: true,
      resetScroll: false,
    });

  return (
    <>
      <RadioGroupPrimitive.Root
        aria-label="List"
        className="mx-auto grid max-w-md grid-cols-5 gap-1 rounded-xl border border-border bg-inset p-1"
        onValueChange={(value) => pick(boardFrom(value))}
        orientation="horizontal"
        value={picked}
      >
        {BOARDS.map(({ id, label }) => (
          <RadioGroupPrimitive.Item
            className="board-tab focus-ring flex h-11 items-center justify-center whitespace-nowrap rounded-lg font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=checked]:bg-card data-[state=checked]:text-foreground data-[state=checked]:shadow-sm"
            key={id}
            value={id}
          >
            {label}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>

      <div aria-busy={waiting} className={cn("transition-opacity", waiting && "opacity-50")}>
        <h2
          aria-live="polite"
          className="mt-5 text-center font-semibold text-foreground text-sm"
          id="board-caption"
        >
          {BOARDS.find(({ id }) => id === board)?.caption}
        </h2>
        {players === null ? (
          <div className="play-card mt-5 px-4 py-3">
            <LoadFailed busy={retrying} onRetry={() => startRetry(async () => router.refresh())}>
              This list didn’t load.
            </LoadFailed>
          </div>
        ) : players.length === 0 ? (
          <EmptyList />
        ) : (
          <>
            <Players board={board} ownId={you?.id} players={players} />
            {you ? <OwnPlace board={board} players={players} you={you} /> : null}
            <Link className="play-cta mx-auto mt-8 max-w-xs" href="/">
              Play today’s puzzle
            </Link>
          </>
        )}
      </div>
    </>
  );
}

function EmptyList() {
  return (
    <div className="play-card mt-5 flex flex-col items-center px-6 py-12 text-center">
      <Trophy aria-hidden className="size-7 text-subtle" />
      <h3 className="play-display mt-4 text-2xl text-foreground">No one is here yet</h3>
      <p className="mt-1.5 max-w-xs text-balance text-muted-foreground text-sm">
        Solve today’s puzzle and first place is yours.
      </p>
      <Link className="play-cta mt-6 max-w-xs" href="/">
        Play today’s puzzle
      </Link>
    </div>
  );
}

interface PlayersProps {
  board: BoardId;
  ownId: string | undefined;
  players: readonly BoardPlayer[];
}

/** The first three stand on a podium, which stands on the list of everyone else. */
function Players({ board, ownId, players }: PlayersProps) {
  const podium = players.length >= PODIUM.length ? players.slice(0, PODIUM.length) : [];
  const rest = players.slice(podium.length);
  return (
    <>
      {podium.length > 0 ? (
        <ol
          aria-labelledby="board-caption"
          className={cn(
            "mt-6 flex items-end justify-center gap-1.5 px-4 sm:gap-2",
            rest.length === 0 && "border-[var(--play-outline)] border-b-2"
          )}
        >
          {podium.map((player, index) => (
            <PodiumPlace
              board={board}
              key={PODIUM[index]?.tier}
              own={player.id === ownId}
              place={index + 1}
              player={player}
            />
          ))}
        </ol>
      ) : null}
      {rest.length > 0 ? (
        <ol
          aria-labelledby="board-caption"
          className={cn(
            "play-card divide-y divide-border overflow-clip",
            podium.length === 0 && "mt-5"
          )}
          start={podium.length + 1}
        >
          {rest.map((player, index) => (
            <Row
              board={board}
              key={player.id}
              own={player.id === ownId}
              place={podium.length + index + 1}
              player={player}
            />
          ))}
        </ol>
      ) : null}
    </>
  );
}

const PODIUM = [
  { tier: "gold", spot: "order-2", emblem: "size-20 sm:size-24", block: "h-24 sm:h-28" },
  { tier: "silver", spot: "order-1", emblem: "size-14 sm:size-16", block: "h-16 sm:h-20" },
  { tier: "bronze", spot: "order-3", emblem: "size-14 sm:size-16", block: "h-11 sm:h-14" },
] as const;

interface PlaceProps {
  board: BoardId;
  own: boolean;
  place: number;
  player: BoardPlayer;
}

function PodiumPlace({ board, own, place, player }: PlaceProps) {
  const { tier, spot, emblem, block } = PODIUM[place - 1] ?? PODIUM[2];
  const { fill, ink } = TIER_COLOR[tier];
  const amount = boardFigure(board, player);
  return (
    <li className={cn("flex min-w-0 max-w-40 flex-1 flex-col items-center text-center", spot)}>
      <RankEmblem className={emblem} emblem={rankForLevel(player.level).emblem} />
      {own ? <You className="relative -mt-2.5 border-2 border-background" /> : null}
      <p className="podium-name mt-1.5 line-clamp-2 w-full font-semibold text-[0.8125rem] text-foreground leading-tight [overflow-wrap:anywhere] sm:text-sm">
        {player.name}
      </p>
      <p className="text-muted-foreground text-xs tabular-nums">
        {formatNumber(amount)} {boardUnit(board, amount)}
      </p>
      <div className={cn("mt-2 w-full overflow-clip rounded-t-xl", block)}>
        <div
          className="podium-block play-display flex h-full items-center justify-center rounded-t-xl border-2 border-[var(--play-outline)] border-b-0 text-3xl"
          style={{ background: fill, color: ink, ["--place" as string]: place }}
        >
          {place}
        </div>
      </div>
    </li>
  );
}

function Row({ board, own, place, player }: PlaceProps) {
  const rank = rankForLevel(player.level);
  const amount = boardFigure(board, player);
  return (
    <li
      aria-current={own || undefined}
      className={cn("flex items-center gap-3 px-3 py-2.5 sm:px-4", own && "bg-[var(--play-tint)]")}
    >
      <span className="w-6 shrink-0 text-center font-semibold text-muted-foreground text-sm tabular-nums">
        {place}
      </span>
      <RankEmblem className="size-11" emblem={rank.emblem} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <span className="truncate">{player.name}</span>
          {own ? <You /> : null}
        </p>
        <p className="flex gap-[0.3em] text-muted-foreground text-xs">
          <span className="truncate">{rank.name},</span>
          <span className="shrink-0">level {formatNumber(player.level)}</span>
        </p>
      </div>
      <Amount board={board} value={amount} />
    </li>
  );
}

function You({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full bg-[var(--play-blue)] px-2 py-0.5 font-semibold text-white text-xs",
        className
      )}
    >
      You
    </span>
  );
}

function Amount({ board, value }: { board: BoardId; value: number }) {
  return (
    <p className="shrink-0 text-right tabular-nums">
      <span className="block font-semibold text-lg leading-6">{formatNumber(value)}</span>
      <span className="block text-xs opacity-80">{boardUnit(board, value)}</span>
    </p>
  );
}

/** Stays on screen while the list scrolls by, just above the menu on a phone. */
function OwnPlace({
  board,
  players,
  you,
}: {
  board: BoardId;
  players: readonly BoardPlayer[];
  you: OwnStanding;
}) {
  const { title, detail } = ownPlace(board, players, you);
  return (
    <section
      aria-label="Your place"
      className="own-place sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 mt-4 mb-1 flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-white sm:gap-3 sm:px-4 lg:bottom-6"
    >
      <span className="shrink-0 rounded-full bg-[var(--play-edge)] p-1">
        <RankEmblem bare className="size-9" emblem={rankForLevel(you.level).emblem} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="play-display text-lg leading-6">{title}</p>
        {detail ? <p className="text-pretty text-sm">{detail}</p> : null}
      </div>
      <Amount board={board} value={boardFigure(board, you)} />
    </section>
  );
}
