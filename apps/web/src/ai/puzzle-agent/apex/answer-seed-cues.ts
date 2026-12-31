import type { PuzzleVisual } from "../visual/composition";
import { resolveCuratedPictogram } from "../visual/curated-pictograms";
import type { AnswerSeedVisualCue } from "./types";

function normalizeCueText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function cueLabel(cue: AnswerSeedVisualCue): string {
  if (cue.kind === "catalog") return `catalog:${cue.concept}`;
  if (cue.kind === "text") return `text:${cue.content}`;
  return `operator:${cue.symbol}`;
}

/**
 * Validate the seed contract before it reaches a paid model call.
 * Catalog cues must resolve to non-quarantined reviewed assets.
 */
export function answerSeedCuePlanIssues(
  cues: readonly AnswerSeedVisualCue[] | undefined
): string[] {
  if (!cues?.length) return [];

  const issues: string[] = [];
  // Repetition carries meaning (e.g. EYE / TO / EYE). A list of the
  // same ingredient alone is still an ambiguous seed, not a composition.
  const seen = new Set(cues.map(cueLabel));
  if (seen.size === 1 && cues.length > 1) {
    issues.push(`Duplicate answer-seed cue: ${cueLabel(cues[0]!)}`);
  }
  for (const cue of cues) {
    if (cue.kind === "catalog") {
      if (!resolveCuratedPictogram(cue.concept)) {
        issues.push(`Answer-seed cue is not an approved catalog concept: ${cue.concept}`);
      }
      continue;
    }

    if (cue.kind === "text" && !normalizeCueText(cue.content)) {
      issues.push("Answer-seed text cue cannot be empty");
      continue;
    }

    if (cue.kind === "operator" && !cue.symbol.trim()) {
      issues.push("Answer-seed operator cue cannot be empty");
    }
  }
  return issues;
}

/**
 * Return missing ingredients after the authoritative board has been composed.
 * This is deliberately deterministic: a prompt suggestion is not evidence
 * that the model actually placed the requested cue on the board.
 */
export function missingAnswerSeedCues(input: {
  visual: PuzzleVisual;
  cues?: readonly AnswerSeedVisualCue[];
}): string[] {
  const cues = input.cues;
  if (!cues?.length) return [];

  // Count actual visible layers once. Normalize aliases before matching,
  // then consume each occurrence so a single glyph cannot do double duty.
  const available = new Map<string, number>();
  for (const layer of input.visual.layers) {
    let key: string;
    if (layer.kind === "pictogram") {
      const concept = resolveCuratedPictogram(layer.concept)?.canonicalConcept;
      if (!concept) continue;
      key = `catalog:${concept}`;
    } else if (layer.kind === "text") {
      key = `text:${normalizeCueText(layer.content)}`;
    } else if (layer.kind === "operator") {
      key = `operator:${layer.symbol.trim()}`;
    } else continue;
    available.set(key, (available.get(key) ?? 0) + 1);
  }
  function consume(key: string): boolean {
    const left = available.get(key) ?? 0;
    if (!left) return false;
    available.set(key, left - 1);
    return true;
  }

  return cues.flatMap((cue) => {
    if (cue.kind === "catalog") {
      const expected = resolveCuratedPictogram(cue.concept)?.canonicalConcept;
      const present = expected && consume(`catalog:${expected}`);
      return present ? [] : [`Missing catalog cue ${cue.concept}`];
    }

    if (cue.kind === "text") {
      const expected = normalizeCueText(cue.content);
      const present = expected && consume(`text:${expected}`);
      return present ? [] : [`Missing text cue ${cue.content}`];
    }

    const present = consume(`operator:${cue.symbol.trim()}`);
    return present ? [] : [`Missing operator cue ${cue.symbol}`];
  });
}

export function formatAnswerSeedCuePlan(cues: readonly AnswerSeedVisualCue[] | undefined): string {
  if (!cues?.length) return "";
  return cues
    .map((cue) => {
      if (cue.kind === "catalog") return `${cue.concept} [reviewed pictogram; ${cue.role}]`;
      if (cue.kind === "text") return `"${cue.content}" [visible text; ${cue.role}]`;
      return `${cue.symbol} [operator; structural-anchor]`;
    })
    .join("; ");
}
