import type { PuzzleTypeSlug } from "./puzzle-types";
export const PUZZLE_TYPE_INFO: Record<
  PuzzleTypeSlug,
  {
    name: string;
    description: string;
    keywords: string[];
    examples: string[];
  }
> = {
  rebus: {
    name: "Rebus puzzles",
    description:
      "Visual word puzzles using emojis, symbols, and text positioning. Combine visual elements to form words and phrases.",
    keywords: [
      "rebus puzzle",
      "visual word puzzle",
      "emoji puzzle",
      "picture puzzle",
      "rebus game",
    ],
    examples: ["🐝 + 4️⃣ = before", "☀️ + 🌻 = sunflower", "🧠 + ⛈️ = brainstorm"],
  },
  "logic-grid": {
    name: "Logic grid puzzles",
    description:
      "Einstein-style puzzles requiring deductive reasoning to solve relationships between multiple categories.",
    keywords: [
      "logic grid puzzle",
      "einstein puzzle",
      "deductive reasoning",
      "logic puzzle",
      "grid puzzle",
    ],
    examples: ["Who lives where?", "What color is each house?", "Solve the relationships"],
  },
  "cryptic-crossword": {
    name: "Cryptic crosswords",
    description:
      "British-style cryptic clues using wordplay, anagrams, homophones, and double definitions.",
    keywords: [
      "cryptic crossword",
      "cryptic clue",
      "wordplay puzzle",
      "anagram puzzle",
      "crossword puzzle",
    ],
    examples: ["Brave insect goes back and forth (4) = LION", "Part of tree in forest (4) = ROOT"],
  },
  "number-sequence": {
    name: "Number sequence puzzles",
    description: "Identify mathematical patterns and predict the next number(s) in a sequence.",
    keywords: [
      "number sequence",
      "pattern recognition",
      "math puzzle",
      "sequence puzzle",
      "number pattern",
    ],
    examples: ["3, 7, 11, 15, ? = 19", "2, 6, 18, 54, ? = 162"],
  },
  "pattern-recognition": {
    name: "Pattern recognition puzzles",
    description: "Visual pattern identification requiring observation and logical thinking.",
    keywords: [
      "pattern recognition",
      "visual pattern",
      "pattern puzzle",
      "observation puzzle",
      "visual logic",
    ],
    examples: ["Find the pattern", "What comes next?", "Identify the rule"],
  },
  "caesar-cipher": {
    name: "Caesar cipher puzzles",
    description: "Decode encrypted messages using Caesar cipher (letter shifting) techniques.",
    keywords: [
      "caesar cipher",
      "cipher puzzle",
      "code breaking",
      "encryption puzzle",
      "cryptography",
    ],
    examples: ["ABC → DEF (shift 3)", "Encrypted message decoding"],
  },
  trivia: {
    name: "Trivia puzzles",
    description:
      "Knowledge-based questions about geography, history, science, pop culture, and more.",
    keywords: [
      "trivia puzzle",
      "trivia question",
      "knowledge puzzle",
      "quiz puzzle",
      "trivia game",
    ],
    examples: ["What is the capital of France?", "In what year did World War II end?"],
  },
};
