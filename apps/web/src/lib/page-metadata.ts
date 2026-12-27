import { generatePageMetadata, generateStaticPageMetadata } from "./seo/metadata";
import type { Metadata } from "./seo/types";
export const PAGE_METADATA: Record<string, Metadata> = {
  "ai-error.tsx": {
    ...generateStaticPageMetadata({
      title: "AI Service Error | Rebuzzle",
      description:
        "AI service temporarily unavailable. We’re experiencing temporary issues with our AI service. Try again or play pre-generated puzzles.",
      url: "/ai-error",
      keywords: ["error", "service unavailable", "technical issue"],
    }),
    robots: {
      index: false,
      follow: false,
    },
  },
  "ai-quota-exceeded.tsx": {
    ...generateStaticPageMetadata({
      title: "AI Quota Exceeded | Rebuzzle",
      description:
        "AI quota limit reached. We’ve hit our daily limit for AI puzzle generation. Pre-generated puzzles are still available.",
      url: "/ai-quota-exceeded",
      keywords: ["quota", "limit", "service status"],
    }),
    robots: {
      index: false,
      follow: false,
    },
  },
  "community.tsx": generatePageMetadata({
    title: "Community rebus puzzles",
    description:
      "Play player-made rebus puzzles from Rebuzzle Studio. Browse community boards, visit creator profiles, and make your own.",
    keywords: ["community rebus", "user generated puzzle", "Rebuzzle Studio", "player puzzles"],
    url: "/community",
  }),
  "dev_.visual-lab.tsx": {
    title: "Visual Lab · Dev Mode",
    robots: { index: false, follow: false },
  },
  "how-it-works.tsx": generateStaticPageMetadata({
    title: "How to Play Rebuzzle | Decode Daily Visual Puzzles",
    description:
      "Learn how to solve Rebuzzle’s daily visual word puzzles—then dive into how Apex, Eve, publish gates, and play-loop AI actually work. Open-source notes and feedback welcome.",
    url: "/how-it-works",
    keywords: [
      "how to play Rebuzzle",
      "how to solve rebus puzzles",
      "daily visual puzzle",
      "picture word puzzles",
      "rebus puzzle tips",
      "Rebuzzle AI architecture",
      "Apex puzzle generator",
    ],
  }),
  "privacy.tsx": generateStaticPageMetadata({
    title: "Privacy Policy | Rebuzzle",
    description:
      "How Rebuzzle handles account details, gameplay, AI processing, and data stored in the iOS app.",
    url: "/privacy",
    keywords: ["privacy policy", "data protection", "GDPR", "user privacy", "data security"],
  }),
  "rebuzzle-vs-wordle.tsx": generatePageMetadata({
    title: "Rebuzzle vs Wordle - Which Puzzle Game is Better?",
    description:
      "Compare Rebuzzle and Wordle side-by-side. Discover why Rebuzzle offers more variety with 7 puzzle types, AI-generated challenges, and free daily puzzles. The ultimate Wordle alternative!",
    url: "/rebuzzle-vs-wordle",
    keywords: [
      "rebuzzle vs wordle",
      "wordle alternative",
      "wordle like games",
      "best wordle alternative",
      "free wordle alternative",
      "puzzle game like wordle",
      "daily puzzle game",
      "rebus puzzle game",
      "word puzzle game",
    ],
  }),
  "studio.tsx": generatePageMetadata({
    title: "Studio — Make a rebus puzzle",
    description:
      "Compose your own Rebuzzle boards with a Framer-style editor. Eve grades fairness, then your puzzle can enter the daily lottery and live on your creator profile.",
    keywords: [
      "create rebus puzzle",
      "user generated rebus",
      "puzzle maker",
      "Rebuzzle Studio",
      "make a rebus",
    ],
    url: "/studio",
  }),
  "terms.tsx": generateStaticPageMetadata({
    title: "Terms of Service | Rebuzzle",
    description:
      "Terms of Service for Rebuzzle - Read our terms and conditions for using our puzzle game service.",
    url: "/terms",
    keywords: ["terms of service", "terms and conditions", "user agreement", "legal"],
  }),
};
