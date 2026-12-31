import { generatePuzzleMetadata } from "@/lib/seo/metadata";
import { metadataHead } from "@/lib/seo/types";
import { type AttemptStatus, loadDailyBoard, type PublicGameData } from "./actions/gameActions";
import type { PageInput } from "./page-data";

export async function homeData({ search }: PageInput) {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.REBUZZLE_E2E === "true" &&
    search.test === "extended-daily"
  ) {
    const riddle = search.clue === "riddle";
    const stack = search.clue === "stack" ? ["TIME", "TIME", "TI(LUCKY)ME"] : null;
    return {
      attemptStatus: { hasAttempt: false, wasSuccessful: false } as AttemptStatus,
      gameData: {
        id: "e2e-extended-daily",
        puzzle: stack
          ? stack.join("\n")
          : riddle
            ? "I have a face that never smiles. I have two hands but no arms. I stand still while my hands move all day. A tiny wheel at my back lets you turn back time. What am I?"
            : search.clue === "letters"
              ? "WHI(1CE)LE"
              : "🐝 + 4",
        puzzleType: riddle ? "riddle" : "rebus",
        visual: stack
          ? {
              styleId: "ink-pictogram-v1",
              mode: "composed",
              layout: "stack",
              unicodeFallback: stack.join("\n"),
              layers: stack.map((content) => ({ kind: "text", content, emphasis: "normal" })),
            }
          : undefined,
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
