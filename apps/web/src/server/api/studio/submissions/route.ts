import {
  CANONICAL_BOARD_HEIGHT_LIMIT_MESSAGE,
  MAX_CANONICAL_BOARD_HEIGHT,
} from "@/ai/puzzle-agent/visual/canonical-contract";
import { MAX_FREE_CANVAS_HEIGHT } from "@/ai/puzzle-agent/visual/composition";
import { layoutPuzzleBoard } from "@/ai/puzzle-agent/visual/layout-plan";
import { getAuthenticatedUser } from "@/lib/auth-middleware";
import { HttpResponse } from "@/lib/http/response";
import { getUserKey, rateLimit } from "@/lib/middleware/rate-limit";
import { publicEveReview, runEveStudioReview } from "@/lib/ugc/eve-review";
import { gradeUserPuzzleSubmission } from "@/lib/ugc/grade-submission";
import { requireStudioUser } from "@/lib/ugc/require-studio-user";
import {
  findSubmissionById,
  listSubmissionsForUser,
  markSubmissionGraded,
  upsertDraftSubmission,
} from "@/lib/ugc/submissions";

const saveLimit = rateLimit({
  windowMs: 60 * 1000,
  maxRequests: 20,
  keyGenerator: (request) => getUserKey(`studio-save:${request.headers.get("x-forwarded-for")}`),
});

function publicSubmission(row: Awaited<ReturnType<typeof listSubmissionsForUser>>[number]) {
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    title: row.title,
    answer: row.answer,
    explanation: row.explanation,
    hints: row.hints,
    techniqueId: row.techniqueId,
    difficulty: row.difficulty,
    rebusPuzzle: row.rebusPuzzle,
    visual: row.visual,
    grade: row.grade,
    eveReview: row.eveReview,
    puzzleId: row.puzzleId,
    featuredOn: row.featuredOn,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

/** GET /api/studio/submissions — list the caller's drafts + submissions. */
export async function GET(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const gate = await requireStudioUser(auth);
  if (!gate.ok) {
    return HttpResponse.json({ error: gate.error }, { status: gate.status });
  }

  const items = await listSubmissionsForUser(gate.user.userId);
  return HttpResponse.json({ submissions: items.map(publicSubmission) });
}

type Body = {
  id?: string;
  title?: string;
  answer?: string;
  explanation?: string;
  hints?: string[];
  techniqueId?: string;
  difficulty?: number;
  layout?: "row" | "stack" | "grid" | "overlay" | "free";
  freeCanvasHeight?: number;
  layers?: unknown[];
  caption?: string;
  submit?: boolean;
  deepReview?: boolean;
};

/** POST /api/studio/submissions — save draft and optionally Eve-review + submit. */
export async function POST(request: Request) {
  const auth = await getAuthenticatedUser(request);
  if (!auth) {
    return HttpResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const gate = await requireStudioUser(auth);
  if (!gate.ok) {
    return HttpResponse.json({ error: gate.error }, { status: gate.status });
  }

  const limit = await saveLimit(request);
  if (limit && !limit.success) {
    return HttpResponse.json({ error: "Too many Studio saves — slow down" }, { status: 429 });
  }

  const body = (await request.json()) as Body;
  const answer = typeof body.answer === "string" ? body.answer.trim() : "";
  const explanation = typeof body.explanation === "string" ? body.explanation.trim() : "";
  const hints = Array.isArray(body.hints)
    ? body.hints.filter((h): h is string => typeof h === "string").map((h) => h.trim())
    : [];
  const techniqueId = typeof body.techniqueId === "string" ? body.techniqueId.trim() : "";
  const difficulty = typeof body.difficulty === "number" ? body.difficulty : 5;
  const layers = Array.isArray(body.layers) ? body.layers : [];
  const title = typeof body.title === "string" ? body.title.trim() : undefined;
  const draftId = typeof body.id === "string" ? body.id : undefined;

  if (
    body.freeCanvasHeight !== undefined &&
    (body.layout !== "free" ||
      !Number.isInteger(body.freeCanvasHeight) ||
      body.freeCanvasHeight < 200 ||
      body.freeCanvasHeight > MAX_FREE_CANVAS_HEIGHT)
  ) {
    return HttpResponse.json({ error: "Invalid free-canvas height" }, { status: 400 });
  }

  if (!answer || !techniqueId || layers.length === 0) {
    return HttpResponse.json(
      { error: "Add at least one board piece, an answer, and a technique." },
      { status: 400 }
    );
  }

  try {
    const visualInput = {
      layout: body.layout,
      ...(body.freeCanvasHeight !== undefined ? { freeCanvasHeight: body.freeCanvasHeight } : {}),
      layers: layers as never,
      caption: typeof body.caption === "string" ? body.caption : undefined,
    };
    if (
      body.submit &&
      layoutPuzzleBoard(visualInput, "desktop-768").height > MAX_CANONICAL_BOARD_HEIGHT
    ) {
      return HttpResponse.json({ error: CANONICAL_BOARD_HEIGHT_LIMIT_MESSAGE }, { status: 400 });
    }

    // Publish path: full Eve review (safety → grade → critique → required screenshot simulation).
    // Draft saves keep the lighter deterministic grade for fast iteration.
    if (body.submit) {
      const beforeReview = draftId ? await findSubmissionById(draftId) : null;
      if (draftId && (!beforeReview || beforeReview.userId !== gate.user.userId))
        throw new Error("Draft not found");
      const review = await runEveStudioReview({
        title,
        answer,
        explanation,
        hints,
        techniqueId,
        difficulty,
        visual: visualInput,
        deepReview: body.deepReview === true,
        excludeSubmissionId: draftId,
      });

      const draft = await upsertDraftSubmission({
        id: draftId,
        expectedUpdatedAt: beforeReview?.updatedAt,
        userId: gate.user.userId,
        username: gate.user.username,
        title,
        answer,
        explanation,
        hints,
        techniqueId,
        difficulty,
        visual: review.grade.visual,
        rebusPuzzle: review.grade.rebusPuzzle,
        answerKey: review.grade.answerKey,
      });

      const eveReview = {
        reviewId: review.reviewId,
        ok: review.ok,
        verdict: review.verdict,
        summary: review.summary,
        blockers: review.blockers,
        warnings: review.warnings,
        checkedAt: review.checkedAt,
        spend: review.spend,
        evidence: review.evidence,
      };

      if (!review.ok) {
        const held = await markSubmissionGraded({
          submission: draft,
          ok: false,
          score: review.grade.score,
          funScore: review.grade.funScore,
          issues: review.blockers.length ? review.blockers : review.grade.issues,
          visual: review.grade.visual,
          rebusPuzzle: review.grade.rebusPuzzle,
          answerKey: review.grade.answerKey,
          eveReview,
          // Hard safety rejects free the key; revise holds pending_grade.
          pendingOnFail: review.verdict !== "reject",
        });
        return HttpResponse.json(
          {
            error:
              review.verdict === "pending"
                ? review.summary
                : "Eve review did not ship — fix the blockers and try again.",
            submission: publicSubmission(held),
            grade: {
              ok: false,
              score: review.grade.score,
              funScore: review.grade.funScore,
              issues: review.blockers.length ? review.blockers : review.grade.issues,
            },
            review: publicEveReview(review),
          },
          { status: 422 }
        );
      }

      const approved = await markSubmissionGraded({
        submission: draft,
        ok: true,
        score: review.grade.score,
        funScore: review.grade.funScore,
        issues: [],
        visual: review.grade.visual,
        rebusPuzzle: review.grade.rebusPuzzle,
        answerKey: review.grade.answerKey,
        eveReview,
      });

      return HttpResponse.json({
        submission: publicSubmission(approved),
        grade: {
          ok: true,
          score: review.grade.score,
          funScore: review.grade.funScore,
          issues: [],
        },
        review: publicEveReview(review),
      });
    }

    const grade = await gradeUserPuzzleSubmission({
      answer,
      explanation,
      hints,
      techniqueId,
      difficulty,
      visual: visualInput,
      excludeSubmissionId: draftId,
    });

    const draft = await upsertDraftSubmission({
      id: draftId,
      userId: gate.user.userId,
      username: gate.user.username,
      title,
      answer,
      explanation,
      hints,
      techniqueId,
      difficulty,
      visual: grade.visual,
      rebusPuzzle: grade.rebusPuzzle,
      answerKey: grade.answerKey,
    });

    return HttpResponse.json({
      submission: publicSubmission(draft),
      grade: {
        ok: grade.ok,
        score: grade.score,
        funScore: grade.funScore,
        issues: grade.issues,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save submission";
    return HttpResponse.json({ error: message }, { status: 400 });
  }
}
