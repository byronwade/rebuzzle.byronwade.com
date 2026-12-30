import { notFound } from "@tanstack/react-router";
import { db } from "@/db";
import type { UserPuzzleSubmission } from "@/db/models";
import { timeframeStart } from "@/db/operations";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { getCachedLeaderboardData } from "@/lib/cache/leaderboard";
import { toPublicVisual } from "@/lib/game/public-visual";
import { resolveCurrentStreak } from "@/lib/game/retention-stats";
import {
  BOARD_SIZE,
  type BoardId,
  type BoardPlayer,
  boardFrom,
  type OwnStanding,
} from "@/lib/leaderboard";
import { blankProgression, loadProgression } from "@/lib/progression/load";
import {
  generateBlogListMetadata,
  generateBlogPostMetadata,
  generatePageMetadata,
  generatePuzzleMetadata,
  generatePuzzleTypeMetadata,
} from "@/lib/seo/metadata";
import { PUZZLE_TYPE_INFO } from "@/lib/seo/puzzle-type-info";
import { isPuzzleTypeSlug } from "@/lib/seo/puzzle-types";
import { metadataHead } from "@/lib/seo/types";
import {
  findSubmissionBySlug,
  listPublicCreatorPuzzles,
  listRecentCommunityPuzzles,
} from "@/lib/ugc/submissions";
import {
  fetchAdjacentPosts,
  fetchBlogPosts,
  fetchBlogPostsPaginated,
  fetchBlogPostWithStats,
} from "./actions/blogActions";
import {
  type AttemptStatus,
  fetchGameOverSolution,
  loadDailyBoard,
  type PublicGameData,
} from "./actions/gameActions";
import { getRequest } from "./request";

export type PageInput = { params: Record<string, string>; search: Record<string, string> };
export async function homeData({ search }: PageInput) {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.REBUZZLE_E2E === "true" &&
    search.test === "extended-daily"
  ) {
    const riddle = search.clue === "riddle";
    return {
      attemptStatus: { hasAttempt: false, wasSuccessful: false } as AttemptStatus,
      gameData: {
        id: "e2e-extended-daily",
        puzzle: riddle
          ? "I have a face that never smiles. I have two hands but no arms. I stand still while my hands move all day. A tiny wheel at my back lets you turn back time. What am I?"
          : "🐝 + 4",
        puzzleType: riddle ? "riddle" : "rebus",
        explanation: "",
        difficulty: 5,
        leaderboard: [],
        hints: ["Listen to the sounds.", "Say the two pieces together."],
        metadata: { publishedAt: "2026-12-28" },
        isCompleted: false,
        blogPost: null,
      } as PublicGameData,
      previewAllowed: false,
      puzzleDay: null,
      e2e: { anonymous: search.player === "guest" },
      head: metadataHead({ title: "Daily puzzle test" }),
    };
  }
  return {
    ...(await loadDailyBoard(search.preview === "true")),
    e2e: null,
    head: metadataHead(
      generatePuzzleMetadata({
        answer: "rebus puzzle",
        puzzleType: "rebus",
        difficulty: 5,
        explanation: "Daily rebus puzzle game",
      })
    ),
  };
}
export async function blogData(_input: PageInput) {
  const paginatedPosts = await fetchBlogPostsPaginated({ page: 1, limit: 20 });
  return {
    paginatedPosts,
    head: metadataHead(generateBlogListMetadata(paginatedPosts.totalCount)),
  };
}
export async function blogPostData({ params }: PageInput) {
  const postWithStats = await fetchBlogPostWithStats(params.slug!);
  if (!postWithStats) throw notFound();
  const [adjacentPosts, allPosts] = await Promise.all([
    fetchAdjacentPosts(postWithStats.date),
    fetchBlogPosts(),
  ]);
  return {
    postWithStats,
    adjacentPosts,
    allPosts,
    head: metadataHead(
      generateBlogPostMetadata({
        title: postWithStats.title,
        slug: postWithStats.slug,
        excerpt: postWithStats.excerpt,
        content: postWithStats.content,
        publishedAt: postWithStats.date,
        answer: postWithStats.answer,
        puzzleType: postWithStats.puzzleType,
      })
    ),
  };
}
export async function puzzleTypeData({ params }: PageInput) {
  if (!isPuzzleTypeSlug(params.type!)) throw notFound();
  const type = params.type as keyof typeof PUZZLE_TYPE_INFO;
  const info = PUZZLE_TYPE_INFO[type];
  return {
    type,
    allPosts: await fetchBlogPosts(),
    head: metadataHead(
      generatePuzzleTypeMetadata(type, info.name, info.description, info.keywords)
    ),
  };
}
function sanitizeSubmissionVisual(
  visual: UserPuzzleSubmission["visual"],
  fallback: string
): UserPuzzleSubmission["visual"] {
  return (toPublicVisual(visual) ?? {
    mode: "unicode",
    layout: "row",
    layers: [],
    unicodeFallback: fallback,
  }) as unknown as UserPuzzleSubmission["visual"];
}

function publicPuzzle(row: UserPuzzleSubmission) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    username: row.username,
    status: row.status,
    rebusPuzzle: row.rebusPuzzle,
    visual: sanitizeSubmissionVisual(row.visual, row.rebusPuzzle),
  };
}
export async function communityData(_input: PageInput) {
  const puzzles = (await listRecentCommunityPuzzles(36)).map(publicPuzzle);
  return { puzzles };
}
export async function communityPuzzleData({ params }: PageInput) {
  const found = await findSubmissionBySlug(params.slug!.trim());
  if (!found || !["approved", "featured"].includes(found.status) || !found.puzzleId)
    throw notFound();
  // Never serialize answers, moderation notes or private submission fields.
  const submission = {
    title: found.title,
    username: found.username,
    slug: found.slug,
    status: found.status,
    puzzleId: found.puzzleId,
    rebusPuzzle: found.rebusPuzzle,
    visual: sanitizeSubmissionVisual(found.visual, found.rebusPuzzle),
    hints: found.hints,
    techniqueId: found.techniqueId,
  };
  return {
    submission,
    head: metadataHead(
      generatePageMetadata({
        title: `${submission.title || "Community rebus"} by ${submission.username}`,
        description: `Play a player-made rebus by ${submission.username} on Rebuzzle.`,
        url: `/community/puzzles/${submission.slug}`,
        author: submission.username,
      })
    ),
  };
}
export async function creatorData({ params }: PageInput) {
  const found = await db.userOps.findByUsername(params.username!.trim());
  if (!found || found.isGuest) throw notFound();
  const [privateStats, puzzles] = await Promise.all([
    db.userStatsOps.findByUserId(found.id),
    listPublicCreatorPuzzles(found.username, 48),
  ]);
  const user = { username: found.username };
  const stats = privateStats ? { level: privateStats.level, wins: privateStats.wins } : null;
  return {
    user,
    stats,
    puzzles: puzzles.map(publicPuzzle),
    head: metadataHead(
      generatePageMetadata({
        title: `${user.username} | Rebuzzle creator`,
        description: `Play rebus puzzles by ${user.username}.`,
        url: `/u/${encodeURIComponent(user.username)}`,
        author: user.username,
      })
    ),
  };
}
/** One of the leaderboard's lists, and where the player asking for it stands. */
export async function leaderboardData({ search }: PageInput) {
  const board = boardFrom(search.list);
  try {
    const [entries, viewer] = await Promise.all([
      board === "streak"
        ? getCachedLeaderboardData(BOARD_SIZE, "allTime", "streak")
        : getCachedLeaderboardData(BOARD_SIZE, board, "points"),
      getAuthenticatedUser(getRequest()),
    ]);
    const players = entries.map(
      ({ user, stats }): BoardPlayer => ({
        id: user.id,
        name: user.username,
        level: stats.level,
        points: stats.points,
        streak: stats.streak,
      })
    );
    const you = viewer ? await ownStanding(viewer.userId, viewer.username, board, players) : null;
    return { board, players, you };
  } catch (error) {
    console.error("[leaderboard loader]", error);
    return { board, players: null, you: null };
  }
}
/** Only someone who isn't on the list costs another read. Without an answer the list still shows. */
async function ownStanding(
  id: string,
  name: string,
  board: BoardId,
  players: readonly BoardPlayer[]
): Promise<OwnStanding | null> {
  const listed = players.find((player) => player.id === id);
  if (listed) return { ...listed, rank: players.indexOf(listed) + 1 };
  try {
    const stats = await db.userStatsOps.findByUserId(id);
    const you = {
      id,
      name,
      level: stats?.level ?? 1,
      points: stats?.points ?? 0,
      streak: stats ? resolveCurrentStreak(stats) : 0,
    };
    if (board === "streak" || you.points === 0) return { ...you, rank: null };
    const opened = timeframeStart(board);
    const counts = !opened || (stats?.lastPlayDate && new Date(stats.lastPlayDate) >= opened);
    return { ...you, rank: counts ? await db.userStatsOps.getUserRank(id, board) : null };
  } catch (error) {
    console.error("[leaderboard own place]", error);
    return null;
  }
}
/** A player's own medals. A visitor gets the whole set with nothing earned yet. */
export async function achievementsData() {
  try {
    const user = await getAuthenticatedUser(getRequest());
    if (!user) return { player: "visitor" as const, progression: blankProgression() };
    const { progression } = await loadProgression(user.userId);
    return {
      player: user.isGuestToken ? ("guest" as const) : ("member" as const),
      progression,
    };
  } catch (error) {
    console.error("[achievements loader]", error);
    return { player: null, progression: null };
  }
}
export async function gameOverData({ search }: PageInput) {
  return { params: search, solution: await fetchGameOverSolution() };
}
