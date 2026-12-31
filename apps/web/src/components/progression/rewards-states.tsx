import { LoadFailed } from "@/components/load-failed";
import { Skeleton } from "@/components/ui/skeleton";

/** Holds the space a day's rewards will take, so nothing jumps when they arrive. */
export function RewardsPlaceholder() {
  return (
    <div aria-hidden="true" className="mt-4 border-border/70 border-t pt-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-[46px] rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-5 w-20" />
      </div>
      <Skeleton className="mt-3 h-3 rounded-full" />
      <Skeleton className="mt-3 h-4 w-3/4" />
      <div className="mt-3 flex min-h-14 items-center gap-3">
        <Skeleton className="size-12 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-44" />
        </div>
      </div>
    </div>
  );
}

export function RewardsUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <LoadFailed className="mt-4 border-border/70 border-t pt-4" onRetry={onRetry}>
      Your XP is saved, but it didn’t load.
    </LoadFailed>
  );
}
