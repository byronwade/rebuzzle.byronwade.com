"use client";

import { ArrowRight } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import { Badge } from "@/components/ui/badge";
import { addCalendarDays, formatDateKey } from "@/lib/game/daily-lock";
import { useLocalDay } from "@/lib/hooks/use-calendar-day";
import { smartQuotes } from "@/lib/typography";

interface BlogPostProps {
  post: {
    slug: string;
    /** The puzzle's day, as YYYY-MM-DD. */
    date: string;
    title: string;
    puzzle: string;
    puzzleType?: string;
    answer: string;
    explanation: string;
    excerpt: string;
    publishedAt?: Date;
    seoMetadata?: {
      readingTime?: number;
      wordCount?: number;
    };
  };
  /** Title level: h3 when the list sits under its own h2. */
  headingLevel?: "h2" | "h3";
}

const puzzleTypeLabels: Record<string, string> = {
  rebus: "Rebus",
  "logic-grid": "Logic grid",
  "cryptic-crossword": "Cryptic",
  "number-sequence": "Sequence",
  "pattern-recognition": "Pattern",
  "caesar-cipher": "Cipher",
  trivia: "Trivia",
};

/**
 * A hairline-separated index row. No card chrome; the rule between rows carries
 * the structure, which keeps a long archive calm.
 */
export default function BlogPost({ post, headingLevel: Heading = "h2" }: BlogPostProps) {
  const today = useLocalDay();
  const isToday = post.date === today;
  const isYesterday = today !== null && post.date === addCalendarDays(today, -1);

  const typeLabel = post.puzzleType
    ? puzzleTypeLabels[post.puzzleType] || post.puzzleType
    : "Puzzle";

  const readingTime =
    post.seoMetadata?.readingTime || Math.ceil((post.excerpt?.length || 100) / 50);

  return (
    <Link className="group block" href={`/blog/${post.slug}`}>
      <article className="-mx-4 rounded-lg px-4 py-6 transition-colors hover:bg-card">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Badge variant="mono">{typeLabel}</Badge>
          {isToday && <Badge variant="secondary">Today</Badge>}
          {isYesterday && <span className="font-mono text-subtle text-xs">Yesterday</span>}
          <span className="ml-auto font-mono text-subtle text-xs tabular-nums">
            {formatDateKey(post.date)} · {readingTime} min
          </span>
        </div>

        <Heading className="mt-3 line-clamp-2 text-balance font-semibold text-foreground text-lg tracking-[-0.03em]">
          {smartQuotes(post.title)}
        </Heading>

        <p className="mt-1.5 line-clamp-2 text-muted-foreground text-sm leading-6">
          {smartQuotes(post.excerpt)}
        </p>

        <span className="mt-3 inline-flex items-center gap-1.5 font-medium text-foreground text-sm">
          Read more
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </article>
    </Link>
  );
}
