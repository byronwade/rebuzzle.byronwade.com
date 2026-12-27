import { Suspense } from "react";
import { GameOverPageSkeleton } from "@/components/page-skeletons";
import { usePageData } from "@/lib/page-data";
import type { gameOverData } from "@/server/page-data";
import GameOverClient from "./game-over-client";

function GameOverContent({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Must await connection() before Date/cookie-dependent server actions.
  // Parallelizing it with fetchGameOverSolution() races prerender and fails the build.
  const { params, solution } = usePageData<Awaited<ReturnType<typeof gameOverData>>>();

  return (
    <GameOverClient
      gameData={{
        answer: solution.answer,
        explanation: solution.explanation,
        difficulty: solution.difficulty,
        puzzleType: solution.puzzleType,
        locked: solution.locked,
        puzzleId: solution.puzzleId,
        metadata: {
          puzzleType: solution.puzzleType,
        },
      }}
      searchParams={params}
    />
  );
}

export default function GameOverPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <Suspense fallback={<GameOverPageSkeleton />}>
      <GameOverContent searchParams={searchParams} />
    </Suspense>
  );
}
