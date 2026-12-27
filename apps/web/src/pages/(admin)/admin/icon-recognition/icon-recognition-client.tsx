"use client";

import { Eye, Loader2, SkipForward } from "lucide-react";
import { type FormEvent, useEffect, useReducer, useState } from "react";
import type {
  BlindIconRecognitionSpecimen,
  IconRecognitionCalibrationReport,
  IconRecognitionPanelId,
  IconRecognitionProgress,
} from "@/ai/puzzle-agent/review/icon-recognition-service";
import { AuthGate } from "@/components/AuthGate";
import Image from "@/components/Image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { fail } from "@/lib/fail";
import { safeJsonParse } from "@/lib/utils";
import { withLoadingFlag } from "@/lib/with-loading-flag";

import { OriginalArtworkControls } from "./original-artwork-controls-client";

type HttpResponse = {
  success?: boolean;
  specimen?: BlindIconRecognitionSpecimen | null;
  progress?: IconRecognitionProgress;
  error?: string;
};

type ReportResponse = {
  success?: boolean;
  report?: IconRecognitionCalibrationReport;
  reviewerProgress?: IconRecognitionProgress;
  error?: string;
};

type PanelState = {
  panelId: IconRecognitionPanelId;
  specimen: BlindIconRecognitionSpecimen | null;
  progress: IconRecognitionProgress | null;
  report: IconRecognitionCalibrationReport | null;
  guess: string;
  error: string | null;
};

type PanelAction =
  | { type: "select-panel"; panelId: IconRecognitionPanelId }
  | { type: "load-start" }
  | {
      type: "load-success";
      specimen: BlindIconRecognitionSpecimen | null;
      progress: IconRecognitionProgress;
    }
  | {
      type: "load-report";
      report: IconRecognitionCalibrationReport;
      progress?: IconRecognitionProgress;
    }
  | { type: "load-error"; error: string }
  | { type: "set-guess"; guess: string }
  | { type: "clear-guess" };

const initialPanelState: PanelState = {
  panelId: "publication",
  specimen: null,
  progress: null,
  report: null,
  guess: "",
  error: null,
};

function panelReducer(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case "select-panel":
      return {
        ...initialPanelState,
        panelId: action.panelId,
      };
    case "load-start":
      return { ...state, error: null, report: null };
    case "load-success":
      return {
        ...state,
        specimen: action.specimen,
        progress: action.progress,
        error: null,
      };
    case "load-report":
      return {
        ...state,
        report: action.report,
        progress: action.progress ?? state.progress,
      };
    case "load-error":
      return { ...state, error: action.error };
    case "set-guess":
      return { ...state, guess: action.guess };
    case "clear-guess":
      return { ...state, guess: "" };
    default:
      return state;
  }
}

function percent(value: number | null): string {
  return value === null ? "No data" : `${(value * 100).toFixed(1)}%`;
}

export function IconRecognitionClient() {
  return (
    <AuthGate>
      <IconRecognitionPageInner />
    </AuthGate>
  );
}

function IconRecognitionPageInner() {
  const { toast } = useToast();
  const [state, dispatch] = useReducer(panelReducer, initialPanelState);
  const { panelId, specimen, progress, report, guess, error } = state;
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await withLoadingFlag(setLoading, async () => {
        if (cancelled) return;
        dispatch({ type: "load-start" });
        try {
          const response = await fetch(`/api/admin/ai/icon-recognition?panel=${panelId}`, {
            cache: "no-store",
          });
          if (cancelled) return;
          if (response.status === 401) {
            window.location.assign("/login");
            return;
          }
          const data = await safeJsonParse<HttpResponse>(response);
          if (cancelled) return;
          if (!response.ok || !data?.progress) {
            fail(data?.error || "Failed to load recognition specimen");
          }
          dispatch({
            type: "load-success",
            specimen: data.specimen ?? null,
            progress: data.progress,
          });
          if (data.progress.complete) {
            const reportResponse = await fetch(
              `/api/admin/ai/icon-recognition?mode=report&panel=${panelId}`,
              { cache: "no-store" }
            );
            if (cancelled) return;
            if (reportResponse.status === 401) {
              window.location.assign("/login");
              return;
            }
            const reportData = await safeJsonParse<ReportResponse>(reportResponse);
            if (cancelled) return;
            if (!reportResponse.ok || !reportData?.report) {
              fail(reportData?.error || "Failed to load calibration report");
            }
            dispatch({
              type: "load-report",
              report: reportData.report,
              progress: reportData.reviewerProgress,
            });
          }
        } catch (loadError) {
          if (cancelled) return;
          dispatch({
            type: "load-error",
            error:
              loadError instanceof Error ? loadError.message : "Failed to load recognition panel",
          });
        }
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [panelId, reloadKey]);

  const submit = async (input: { uncertain: boolean }) => {
    if (!specimen || isSubmitting) return;
    if (!input.uncertain && !guess.trim()) {
      toast({ title: "Enter the object name or choose I don't know", variant: "destructive" });
      return;
    }
    await withLoadingFlag(setIsSubmitting, async () => {
      try {
        const response = await fetch("/api/admin/ai/icon-recognition", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            panelId,
            fixtureId: specimen.fixtureId,
            guess: input.uncertain ? "" : guess,
            uncertain: input.uncertain,
          }),
        });
        const data = await safeJsonParse<HttpResponse>(response);
        if (!response.ok) fail(data?.error || "Failed to save response");
        dispatch({ type: "clear-guess" });
        setReloadKey((key) => key + 1);
      } catch (saveError) {
        toast({
          title: "Response not saved",
          description: saveError instanceof Error ? saveError.message : "Try again",
          variant: "destructive",
        });
      }
    });
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit({ uncertain: false });
  };

  const selectPanel = (nextPanelId: IconRecognitionPanelId) => {
    if (nextPanelId === panelId) return;
    dispatch({ type: "select-panel", panelId: nextPanelId });
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const completion = progress ? (progress.completed / Math.max(1, progress.total)) * 100 : 0;

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <Eye className="h-6 w-6 text-primary" />
          <h1 className="font-semibold text-2xl">Blind icon recognition panel</h1>
        </div>
        <p className="max-w-2xl text-muted-foreground text-sm">
          Name only what you can see. Intended labels, aliases, and correctness are withheld until
          your full panel is complete so later answers cannot be coached.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Review cohort</CardTitle>
          <CardDescription>
            Cohorts are scored independently so experimental assets cannot inherit evidence from the
            production catalog.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Button
            aria-pressed={panelId === "publication"}
            onClick={() => selectPanel("publication")}
            type="button"
            variant={panelId === "publication" ? "default" : "outline"}
          >
            Publication catalog
          </Button>
          <Button
            aria-pressed={panelId === "candidates"}
            onClick={() => selectPanel("candidates")}
            type="button"
            variant={panelId === "candidates" ? "default" : "outline"}
          >
            Replacement candidates
          </Button>
          <Button
            aria-pressed={panelId === "originals"}
            onClick={() => selectPanel("originals")}
            type="button"
            variant={panelId === "originals" ? "default" : "outline"}
          >
            Original artwork candidates
          </Button>
          <p className="text-muted-foreground text-xs sm:col-span-3">
            {panelId === "publication"
              ? "Qualifies every icon currently allowed in generated puzzles."
              : panelId === "originals"
                ? "Blindly mixes original Rebuzzle drawings with known controls. Five qualified reviewers must complete the panel. Recognition evidence does not automatically approve artwork for puzzles."
                : "Blindly mixes quarantined replacements with known controls. Candidate answers count only after a reviewer completes the panel and passes the hidden control screen."}
          </p>
        </CardContent>
      </Card>

      {progress && (
        <Card>
          <CardContent className="space-y-2 pt-6">
            <div className="flex justify-between text-sm">
              <span>Personal progress</span>
              <span>
                {progress.completed} / {progress.total}
              </span>
            </div>
            <Progress value={completion} />
          </CardContent>
        </Card>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Panel unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {specimen && !report && (
        <Card>
          <CardHeader>
            <CardTitle>What object is this?</CardTitle>
            <CardDescription>
              Rendered at the exact {specimen.sizePx}px player size. Use a short, ordinary noun.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex min-h-48 items-center justify-center rounded-xl border bg-[#fffdf7]">
              {/* The payload intentionally has no intended label or asset identifier. */}
              <Image
                alt="Unlabeled pictogram for blind recognition"
                height={specimen.sizePx}
                src={`data:image/svg+xml,${encodeURIComponent(specimen.svg)}`}
                style={{ width: specimen.sizePx, height: specimen.sizePx }}
                unoptimized
                width={specimen.sizePx}
              />
            </div>
            <form className="space-y-3" onSubmit={onSubmit}>
              <Input
                aria-label="Object name"
                autoComplete="off"
                autoFocus
                disabled={isSubmitting}
                maxLength={100}
                onChange={(event) => dispatch({ type: "set-guess", guess: event.target.value })}
                placeholder="Your answer"
                spellCheck={false}
                value={guess}
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button className="sm:flex-1" disabled={isSubmitting} type="submit">
                  {isSubmitting && (
                    <Loader2 data-icon="inline-start" className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Record answer
                </Button>
                <Button
                  disabled={isSubmitting}
                  onClick={() => void submit({ uncertain: true })}
                  type="button"
                  variant="outline"
                >
                  <SkipForward className="mr-2 h-4 w-4" data-icon="inline-start" /> I don't know
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {report && (
        <div className="space-y-6">
          <Alert variant={report.marketLeadingReady ? "default" : "destructive"}>
            <AlertTitle>Blind panel complete</AlertTitle>
            <AlertDescription>
              Aggregate status: {report.status}. This report includes all independent reviewer
              decisions for the {report.panelId} cohort ({report.catalogVersion}).
            </AlertDescription>
          </Alert>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardDescription>Fixture coverage</CardDescription>
                <CardTitle>{percent(report.coverageRate)}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-sm">
                {report.coveredFixtures}/{report.fixtureCount} have at least{" "}
                {report.requiredReviewersPerFixture} reviewers
              </CardContent>
            </Card>
            {report.sizeScores.map((score) => (
              <Card key={score.sizePx}>
                <CardHeader>
                  <CardDescription>{score.sizePx}px top-1 naming</CardDescription>
                  <CardTitle>{percent(score.accuracy)}</CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground text-sm">
                  {score.correct}/{score.decisions} correct decisions
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Readiness gates</CardTitle>
              <CardDescription>
                Both sizes require complete {report.requiredReviewersPerFixture}-reviewer coverage.
                Release is 90%; market-leading is 97%.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Badge variant={report.releaseReady ? "default" : "secondary"}>
                Release {report.releaseReady ? "passed" : "not proven"}
              </Badge>
              <Badge variant={report.marketLeadingReady ? "default" : "secondary"}>
                Market-leading {report.marketLeadingReady ? "passed" : "not proven"}
              </Badge>
              <Badge variant="outline">{report.reviewerCount} reviewers</Badge>
              <Badge variant="outline">{report.decisionCount} decisions</Badge>
              {report.panelId !== "publication" && (
                <>
                  <Badge variant={report.controlGatePassed ? "default" : "destructive"}>
                    Controls {report.controlGatePassed ? "passed" : "not proven"}
                  </Badge>
                  <Badge variant="outline">
                    {report.qualifiedReviewerCount}/{report.submittedReviewerCount} qualified
                  </Badge>
                </>
              )}
            </CardContent>
          </Card>

          {report.panelId === "originals" && <OriginalArtworkControls />}
          {report.panelId !== "publication" && (
            <Card>
              <CardHeader>
                <CardTitle>Candidate promotion evidence</CardTitle>
                <CardDescription>
                  Each eligible concept has complete evidence, at least 90% aggregate naming, at
                  least {percent(report.specimenAccuracyFloor)} at each player size, and a passing
                  hidden-control cohort.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="default">
                    {report.promotionEligibleConceptIds.length} eligible
                  </Badge>
                  <Badge variant="secondary">
                    {report.blockedCandidateConceptIds.length} blocked
                  </Badge>
                  {report.excludedReviewerCount > 0 && (
                    <Badge variant="destructive">
                      {report.excludedReviewerCount} reviewer(s) excluded by controls
                    </Badge>
                  )}
                </div>
                {report.promotionEligibleConceptIds.length > 0 && (
                  <p className="text-sm">
                    Eligible: {report.promotionEligibleConceptIds.join(", ")}
                  </p>
                )}
                {report.blockedCandidateConceptIds.length > 0 && (
                  <p className="text-muted-foreground text-sm">
                    Not eligible: {report.blockedCandidateConceptIds.join(", ")}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {report.weakFixtures.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Quarantine candidates</CardTitle>
                <CardDescription>
                  These individual player-size specimens are below the{" "}
                  {percent(report.specimenAccuracyFloor)} hard floor and block promotion.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {report.weakFixtures.slice(0, 20).map((fixture) => (
                  <div
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                    key={fixture.fixtureId}
                  >
                    <span>
                      {fixture.conceptId} at {fixture.sizePx}px
                    </span>
                    <Badge variant="destructive">{percent(fixture.accuracy)}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {report.conceptScores.some((score) => score.decisions > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Weakest concepts</CardTitle>
                <CardDescription>
                  Lowest aggregate human naming accuracy, including unknown answers.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {report.conceptScores
                  .filter((score) => score.decisions > 0)
                  .slice(0, 12)
                  .map((score) => (
                    <div
                      className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                      key={score.conceptId}
                    >
                      <span>{score.conceptId}</span>
                      <Badge variant="secondary">
                        {percent(score.accuracy)} ({score.correct}/{score.decisions})
                      </Badge>
                    </div>
                  ))}
              </CardContent>
            </Card>
          )}

          {report.topConfusions.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Top semantic confusions</CardTitle>
                <CardDescription>
                  Use these pairs to replace or redraw weak catalog assets.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {report.topConfusions.map((confusion) => (
                  <div
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                    key={`${confusion.intendedConcept}:${confusion.guessedConcept}`}
                  >
                    <span>
                      {confusion.intendedConcept} → {confusion.guessedConcept}
                    </span>
                    <Badge variant="secondary">{confusion.count}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
