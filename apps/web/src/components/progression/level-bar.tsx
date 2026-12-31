import { cn } from "@/lib/utils";

interface LevelBarProps {
  /** 0 to 1. */
  to: number;
  /** Fills up from here when it appears. */
  from?: number;
  className?: string;
}

/** Decoration for a line of text that says the same thing. */
export function LevelBar({ to, from, className }: LevelBarProps) {
  return (
    <div aria-hidden="true" className={cn("level-bar", className)}>
      <span
        data-grow={from === undefined ? undefined : ""}
        style={{ ["--to" as string]: to, ["--from" as string]: from }}
      />
    </div>
  );
}
