import { notFound } from "@tanstack/react-router";
import { db } from "@/db";
import type { UserPuzzleSubmission } from "@/db/models";
import { getCollection } from "@/db/mongodb";
import { getCachedLeaderboardData } from "@/lib/cache/leaderboard";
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
  canUsePuzzlePreview,
  fetchGameData,
  fetchGameOverSolution,
  isPuzzleCompletedForToday,
} from "./actions/gameActions";

export type PageInput = { params: Record<string, string>; search: Record<string, string> };
export async function homeData({ search }: PageInput) {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.REBUZZLE_E2E === "true" &&
    search.test === "extended-daily"
  ) {
    return {
      attemptStatus: { hasAttempt: false, wasSuccessful: false },
      gameData: {
        id: "e2e-extended-daily",
        puzzle: "🐝 + 4",
        puzzleType: "rebus",
        explanation: "",
        difficulty: 5,
        leaderboard: [],
        hints: [],
        isCompleted: false,
        blogPost: null,
      } as Awaited<ReturnType<typeof fetchGameData>>,
      previewAllowed: false,
      failed: false,
      e2e: true,
      head: metadataHead({ title: "Daily puzzle test" }),
    };
  }
  try {
    const [attemptStatus, gameData, previewAllowed] = await Promise.all([
      isPuzzleCompletedForToday(),
      fetchGameData(false),
      search.preview === "true" ? canUsePuzzlePreview() : Promise.resolve(false),
    ]);
    return {
      attemptStatus,
      gameData,
      previewAllowed,
      failed: false,
      e2e: false,
      head: metadataHead(
        generatePuzzleMetadata({
          answer: "rebus puzzle",
          puzzleType: "rebus",
          difficulty: 5,
          explanation: "Daily rebus puzzle game",
        })
      ),
    };
  } catch (error) {
    console.error("[home loader]", error);
    return {
      attemptStatus: null,
      gameData: null,
      previewAllowed: false,
      failed: true,
      e2e: false,
      head: metadataHead(
        generatePageMetadata({
          title: "Daily rebus puzzle",
          description: "Play today's Rebuzzle puzzle.",
          url: "/",
        })
      ),
    };
  }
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
function publicPuzzle(row: UserPuzzleSubmission) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    username: row.username,
    status: row.status,
    rebusPuzzle: row.rebusPuzzle,
    visual: row.visual,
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
    visual: found.visual,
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
export async function leaderboardData(_input: PageInput) {
  return { leaderboard: await getCachedLeaderboardData(25, "allTime", "points") };
}
export async function gameOverData({ search }: PageInput) {
  return { params: search, solution: await fetchGameOverSolution() };
}
export async function unsubscribeData({ search: params }: PageInput) {
  let status: "success" | "error" | "not-found" = "not-found";
  const email: string | null = params.email ?? null;
  if (params.error) status = "error";
  else if (params.success === "true") status = "success";
  else if (params.email || params.userId) {
    try {
      const query = params.userId
        ? { userId: params.userId }
        : { email: params.email!.toLowerCase().trim() };
      await getCollection("emailSubscriptions").updateOne(query, {
        $set: { enabled: false, updatedAt: new Date() },
      });
      status = "success";
    } catch {
      status = "error";
    }
  }
  return { status, email };
}
