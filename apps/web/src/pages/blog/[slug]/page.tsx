import { Puzzle } from "lucide-react";
import { Suspense } from "react";
import { AppLink as Link } from "@/components/AppLink";
import BlogPostContent from "@/components/BlogPostContent";
import { FAQSection, PostNavigation, PuzzleStatsCard } from "@/components/blog";
import Layout from "@/components/Layout";
import { ContentPageSkeleton } from "@/components/page-skeletons";
import { Button } from "@/components/ui/button";
import { usePageData } from "@/lib/page-data";
import { serializeJsonLd } from "@/lib/seo/json-ld";
import {
  generateArticleSchema,
  generateBreadcrumbSchema,
  generateFAQPageSchema,
  generateHowToSchema,
} from "@/lib/seo/structured-data";
import { smartQuotes } from "@/lib/typography";
import type { blogPostData } from "@/server/page-data";

const puzzleTypeLabels: Record<string, string> = {
  rebus: "Rebus",
  "logic-grid": "Logic Grid",
  "cryptic-crossword": "Cryptic Crossword",
  "number-sequence": "Number Sequence",
  "pattern-recognition": "Pattern Recognition",
  "caesar-cipher": "Caesar Cipher",
  trivia: "Trivia",
};

function BlogPostSkeleton() {
  return (
    <Layout>
      <ContentPageSkeleton className="py-12 md:py-16" />
    </Layout>
  );
}

function BlogPostBody({ params }: { params: Promise<{ slug: string }> }) {
  const { postWithStats, adjacentPosts, allPosts } =
    usePageData<Awaited<ReturnType<typeof blogPostData>>>();

  const post = postWithStats;

  const articleSchema = generateArticleSchema({
    title: post.title,
    slug: post.slug,
    content: post.content,
    excerpt: post.excerpt,
    publishedAt: post.date,
    updatedAt: post.date,
    authorId: "rebuzzle-team",
    puzzleId: post.answer,
    answer: post.answer,
    puzzleType: post.puzzleType,
  });

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: "/" },
    { name: "Blog", url: "/blog" },
    { name: post.title, url: `/blog/${post.slug}` },
  ]);

  const puzzleTypeName = post.puzzleType
    ? puzzleTypeLabels[post.puzzleType] || post.puzzleType
    : "Rebus";

  const howToSchema = generateHowToSchema({
    name: `How to Solve ${puzzleTypeName} Puzzles`,
    description: `Learn how to solve ${puzzleTypeName.toLowerCase()} puzzles`,
    steps: [
      { name: "Analyze the Puzzle", text: "Examine all elements carefully" },
      { name: "Look for Patterns", text: "Find connections and relationships" },
      { name: "Make Your Guess", text: "Submit your answer" },
    ],
  });

  const faqSchema =
    post.sections?.faq && post.sections.faq.length > 0
      ? generateFAQPageSchema(post.sections.faq)
      : null;

  const relatedPosts = post.puzzleType
    ? allPosts.filter((p) => p.puzzleType === post.puzzleType && p.slug !== post.slug).slice(0, 3)
    : [];

  const puzzleStats = post.puzzleStats
    ? {
        solveRate: post.puzzleStats.solveRate ?? 0,
        avgSolveTime: post.puzzleStats.avgSolveTime ?? 0,
        totalAttempts: post.puzzleStats.totalAttempts ?? 0,
        hintsUsedAvg: post.puzzleStats.hintsUsedAvg ?? 0,
        difficultyComparison: post.puzzleStats.difficultyComparison ?? "average",
      }
    : undefined;

  return (
    <Layout>
      <script
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleSchema) }}
        type="application/ld+json"
      />
      <script
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}
        type="application/ld+json"
      />
      <script
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(howToSchema) }}
        type="application/ld+json"
      />
      {faqSchema && (
        <script
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqSchema) }}
          type="application/ld+json"
        />
      )}

      <div className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
        <BlogPostContent post={post} />

        {puzzleStats && <PuzzleStatsCard className="mt-10" stats={puzzleStats} />}

        {post.sections?.faq && post.sections.faq.length > 0 && (
          <FAQSection className="mt-10" faqs={post.sections.faq} />
        )}

        <PostNavigation className="mt-10" next={adjacentPosts.next} prev={adjacentPosts.prev} />

        {relatedPosts.length > 0 && (
          <div className="mt-14 border-border border-t pt-10">
            <p className="eyebrow flex items-center gap-2">
              <Puzzle className="size-3" />
              More {puzzleTypeName} puzzles
            </p>
            <div className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {relatedPosts.map((relatedPost) => (
                <Link
                  className="block px-4 py-3.5 transition-colors hover:bg-inset"
                  href={`/blog/${relatedPost.slug}`}
                  key={relatedPost.slug}
                >
                  <p className="truncate font-medium text-foreground text-sm">
                    {smartQuotes(relatedPost.title)}
                  </p>
                  {relatedPost.excerpt && (
                    <p className="mt-0.5 truncate text-muted-foreground text-xs">
                      {smartQuotes(relatedPost.excerpt)}
                    </p>
                  )}
                </Link>
              ))}
            </div>

            <Button asChild className="mt-4 w-full" variant="outline">
              <Link href={`/puzzles/${post.puzzleType}`}>View all {puzzleTypeName} puzzles</Link>
            </Button>
          </div>
        )}

        <div className="mt-12 text-center">
          <Link
            className="inline-flex h-11 items-center text-muted-foreground text-sm transition-colors hover:text-foreground"
            href="/blog"
          >
            ← Back to blog
          </Link>
        </div>
      </div>
    </Layout>
  );
}

/** Sync shell — stream post body inside Suspense (Cache Components). */
export default function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<BlogPostSkeleton />}>
      <BlogPostBody params={params} />
    </Suspense>
  );
}
