import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface LoadFailedProps {
  /** Already trying again. */
  busy?: boolean;
  /** What's missing, in one line. */
  children: ReactNode;
  className?: string;
  onRetry: () => void;
}

/** Stands in for one part of a page that didn't load, with a way to ask for it again. */
export function LoadFailed({ busy = false, children, className, onRetry }: LoadFailedProps) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-2", className)}
      role="status"
    >
      <p className="text-muted-foreground text-sm">{children}</p>
      <Button className="h-11" disabled={busy} onClick={onRetry} size="sm" variant="outline">
        {busy ? <Loader2 aria-hidden className="animate-spin" /> : null}
        Try again
      </Button>
    </div>
  );
}
