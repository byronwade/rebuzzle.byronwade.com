"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { RebuzzleMark } from "@/components/brand/RebuzzleLogo";
import Layout from "@/components/Layout";
import { StatusPage } from "@/components/StatusPage";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/lib/navigation";

interface FailedProps {
  error: unknown;
  /** Clears the error. Missing while the server draws the page. */
  reset?: () => void;
}

/** True when the request never reached the site. Each browser has its own words for that. */
function isOffline(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return (
    error instanceof TypeError && /^(Failed to fetch|Load failed|NetworkError)/.test(error.message)
  );
}

// Trying again draws this screen anew when it fails, which would lose the keyboard's place.
const takeFocus = (button: HTMLButtonElement | null) => button?.focus({ preventScroll: true });

function Message({ error, reset }: FailedProps) {
  const { refresh } = useRouter();
  const atHome = usePathname() === "/";
  const [busy, setBusy] = useState(false);

  const retry = async () => {
    setBusy(true);
    // Asks for the page's data again. Only clearing the error would draw the same failure.
    await refresh();
    setBusy(false);
    reset?.();
  };

  return (
    <div className="flex flex-col items-center px-4 py-16" role="alert">
      <RebuzzleMark className="size-12" title="Rebuzzle" />
      <StatusPage
        actions={
          <>
            <Button disabled={busy} onClick={retry} ref={takeFocus} size="lg">
              {busy ? <Loader2 aria-hidden className="animate-spin" /> : null}
              Try again
            </Button>
            {atHome ? null : (
              <Button asChild size="lg" variant="outline">
                <Link href="/">Play today’s puzzle</Link>
              </Button>
            )}
          </>
        }
        className="min-h-0 px-0 pt-6 pb-0"
        description={
          isOffline(error)
            ? "You seem to be offline. Check your connection, then try again."
            : "Something went wrong on our side. Try again in a moment."
        }
        title="This page didn’t load."
      />
      {process.env.NODE_ENV === "development" ? (
        <pre className="mt-8 max-w-full overflow-auto rounded-lg border border-border bg-inset p-4 text-left font-mono text-muted-foreground text-xs">
          {error instanceof Error ? (error.stack ?? error.message) : String(error)}
        </pre>
      ) : null}
    </div>
  );
}

/** Stands in for a page whose data or content failed. The menus stay, so there is a way on. */
export function PageFailed(props: FailedProps) {
  return (
    <Layout>
      <Message {...props} />
    </Layout>
  );
}

/** The same message for when the app around the page failed, and with it the menus. */
export function AppFailed(props: FailedProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center" id="main-content">
      <Message {...props} />
    </main>
  );
}
