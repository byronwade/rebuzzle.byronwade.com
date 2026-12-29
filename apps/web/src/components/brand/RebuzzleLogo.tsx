import { cn } from "@/lib/utils";

type LogoSize = "sm" | "md" | "lg";

const MARK_SIZE: Record<LogoSize, string> = {
  sm: "size-6",
  md: "size-7",
  lg: "size-9",
};

const WORDMARK_SIZE: Record<LogoSize, string> = {
  sm: "text-[15px]",
  md: "text-[17px]",
  lg: "text-xl",
};

type RebuzzleMarkProps = {
  className?: string;
  title?: string;
};

/** Eve, drawn with the same grid as the native play tile. */
export function RebuzzleMark({ className, title }: RebuzzleMarkProps) {
  return (
    <svg
      aria-hidden={title ? undefined : true}
      className={cn("shrink-0", className)}
      fill="none"
      role={title ? "img" : undefined}
      viewBox="-1 -1 43 43"
      xmlns="http://www.w3.org/2000/svg"
    >
      {title ? <title>{title}</title> : null}
      <g transform="rotate(-6 20 20)">
        <rect x="2" y="7" width="33" height="32" rx="10" fill="#142976" />
        <rect x="2" y="5" width="33" height="32" rx="10" fill="#264fc5" />
        <path d="M13 16v3m11-3v3" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M13 26Q18.5 31.5 24 26" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M33 .5 35 5 40 7 35 9 33 14 31 9 26 7 31 5Z"
          stroke="#191e32"
          strokeLinejoin="round"
          fill="#ffc73d"
        />
      </g>
    </svg>
  );
}

type RebuzzleLogoProps = {
  className?: string;
  markClassName?: string;
  size?: LogoSize;
  showWordmark?: boolean;
  title?: string;
};

export function RebuzzleLogo({
  className,
  markClassName,
  size = "md",
  showWordmark = true,
  title = "Rebuzzle",
}: RebuzzleLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <RebuzzleMark
        className={cn(MARK_SIZE[size], markClassName)}
        title={showWordmark ? undefined : title}
      />
      {showWordmark ? (
        <span
          className={cn("font-semibold text-foreground tracking-[-0.04em]", WORDMARK_SIZE[size])}
        >
          Rebuzzle
        </span>
      ) : null}
    </span>
  );
}
