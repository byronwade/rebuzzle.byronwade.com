import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import {
  createRootRoute,
  HeadContent,
  isNotFound,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { Suspense } from "react";
import { AppCommandMenu } from "@/components/AppCommandMenu";
import { AuthProvider } from "@/components/AuthProvider";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppFailed } from "@/components/page-failed";
import { PageProgress } from "@/components/page-progress";
import { ThemeHotkey } from "@/components/ThemeHotkey";
import { THEME_BOOTSTRAP, ThemeProvider } from "@/components/ThemeProvider";
import { Toaster } from "@/components/ui/toaster";
import { VisualThemeProvider } from "@/components/VisualThemeProvider";
import { useFormKeyboard } from "@/lib/hooks/useFormKeyboard";
import { sessionLoader } from "@/lib/page-loaders";
import { serializeJsonLd } from "@/lib/seo/json-ld";
import {
  generateOrganizationSchema,
  generateSoftwareApplicationSchema,
  generateWebSiteSchema,
} from "@/lib/seo/structured-data";
import { VISUAL_THEME_BOOTSTRAP_SCRIPT } from "@/lib/visual-theme";
import stylesheet from "@/pages/globals.css?url";
import NotFound from "@/pages/not-found";
import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import "@fontsource/press-start-2p";

export const Route = createRootRoute({
  loader: () => sessionLoader(),
  head: ({ matches }) => {
    const missing = matches.some((match) => isNotFound(match.error));
    return {
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
        },
        { title: missing ? "Page not found | Rebuzzle" : "Rebuzzle | Daily rebus puzzle game" },
        ...(missing ? [{ name: "robots", content: "noindex, follow" }] : []),
        {
          name: "description",
          content: "Solve the daily rebus, build your streak, and explore community puzzles.",
        },
        { name: "theme-color", content: "#f7f4ee", media: "(prefers-color-scheme: light)" },
        { name: "theme-color", content: "#0a0a0a", media: "(prefers-color-scheme: dark)" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { name: "apple-mobile-web-app-title", content: "Rebuzzle" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "application-name", content: "Rebuzzle" },
        { name: "format-detection", content: "telephone=no,email=no,address=no" },
      ],
      links: [
        // Without this, slow phones show the first words in another typeface and then change them.
        {
          rel: "preload",
          href: interLatin,
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
        { rel: "stylesheet", href: stylesheet },
        { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/manifest.json" },
        {
          rel: "alternate",
          type: "application/rss+xml",
          href: "/feed.xml",
          title: "Rebuzzle Blog RSS Feed",
        },
      ],
    };
  },
  shellComponent: Document,
  component: App,
  notFoundComponent: NotFound,
  errorComponent: AppFailed,
});
function App() {
  useFormKeyboard();
  const session = Route.useLoaderData();
  return (
    <PageErrorBoundary>
      <ThemeProvider>
        <VisualThemeProvider>
          <AuthProvider initialSession={session}>
            <PageProgress />
            <ThemeHotkey />
            <AppCommandMenu />
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
            <Toaster />
          </AuthProvider>
        </VisualThemeProvider>
      </ThemeProvider>
    </PageErrorBoundary>
  );
}
/** Lets go of a crashed page's error once the player has moved on to another page. */
function PageErrorBoundary({ children }: { children: React.ReactNode }) {
  // The page on screen, not one that is still loading.
  const page = useRouterState({ select: (state) => state.matches.at(-1)?.id });
  return <ErrorBoundary resetKeys={[page]}>{children}</ErrorBoundary>;
}
function Document({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-skin="default" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `${THEME_BOOTSTRAP};${VISUAL_THEME_BOOTSTRAP_SCRIPT}`,
          }}
        />
        {[
          generateOrganizationSchema(),
          generateWebSiteSchema(),
          generateSoftwareApplicationSchema(),
        ].map((schema, index) => (
          <script
            key={index}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
          />
        ))}
      </head>
      <body className="min-h-screen overflow-x-clip bg-background font-sans antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:bg-foreground focus:px-4 focus:py-2 focus:text-background"
        >
          Skip to content
        </a>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
