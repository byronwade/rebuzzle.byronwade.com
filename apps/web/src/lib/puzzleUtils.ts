/**
 * Puzzle Utility Functions
 *
 * Helper functions for working with puzzle-type agnostic puzzles
 */

// Kept out of the AI registry so reading a display label never imports the
// generation prompts or validation schemas. A contract test checks every label.
const TYPE_NAMES: Readonly<Record<string, string>> = {
  rebus: "Rebus Puzzle",
  "word-puzzle": "Word Puzzle",
  riddle: "Riddle",
  "logic-grid": "Logic Grid Puzzle",
  "number-sequence": "Number Sequence",
  "caesar-cipher": "Caesar Cipher",
  "word-ladder": "Word Ladder",
  "pattern-recognition": "Pattern Recognition",
  trivia: "Trivia Question",
  "cryptic-crossword": "Cryptic Crossword Clue",
};

export function getPuzzleDisplayFieldName(puzzleType: string): string {
  return puzzleType === "rebus" ? "rebusPuzzle" : "puzzle";
}

/**
 * Interface representing a puzzle object with potential legacy fields
 */
export interface PuzzleLike {
  puzzle?: string;
  rebusPuzzle?: string;
  puzzleType?: string;
  metadata?: {
    puzzleType?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Extract the puzzle display value from a puzzle object
 * Handles both new (puzzle) and legacy (rebusPuzzle) fields
 */
export function getPuzzleDisplay(puzzle: PuzzleLike, puzzleType?: string): string {
  // Try new generic field first
  if (puzzle.puzzle) {
    return puzzle.puzzle;
  }

  // Try legacy rebus field
  if (puzzle.rebusPuzzle) {
    return puzzle.rebusPuzzle;
  }

  // Try to get from puzzle type config
  if (puzzleType) {
    const fieldName = getPuzzleDisplayFieldName(puzzleType);
    if (typeof puzzle[fieldName] === "string") {
      return puzzle[fieldName] as string;
    }
  }

  // Fallback: try common field names
  return (
    (puzzle.puzzleText as string) || (puzzle.content as string) || (puzzle.display as string) || ""
  );
}

/**
 * Get puzzle type from puzzle object
 */
export function getPuzzleType(puzzle: PuzzleLike): string {
  return puzzle.puzzleType || puzzle.metadata?.puzzleType || "rebus";
}

/**
 * Get puzzle type display name
 */
export function getPuzzleTypeName(puzzleType: string): string {
  return Object.hasOwn(TYPE_NAMES, puzzleType) ? TYPE_NAMES[puzzleType]! : puzzleType;
}
