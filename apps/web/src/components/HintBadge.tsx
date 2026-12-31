"use client";

import { scoringConfig } from "@rebuzzle/config";
import { LightbulbIcon, LockIcon, UnlockIcon } from "lucide-react";
import { useState } from "react";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { analyticsEvents, trackEvent } from "@/lib/analytics";
import { smartQuotes } from "@/lib/typography";
import { cn } from "@/lib/utils";

const HINT_COST = scoringConfig.hints.penaltyPerHint;

interface HintBadgeProps {
  hints: string[];
  className?: string;
  onHintReveal?: (hintIndex: number) => void;
  gameId?: string;
  revealedHints: number;
  scoreLocked?: boolean;
}

export function HintBadge({
  hints = [],
  className,
  onHintReveal,
  gameId,
  revealedHints,
  scoreLocked,
}: HintBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);

  const handleRevealNextHint = () => {
    if (revealedHints < hints.length) {
      const newRevealedCount = revealedHints + 1;
      // Track hint usage
      trackEvent(analyticsEvents.HINTS_REVEALED, {
        hintNumber: newRevealedCount,
        totalHints: hints.length,
        gameId,
      });

      // Notify parent component
      onHintReveal?.(newRevealedCount - 1);
    }
  };

  if (!hints || hints.length === 0) return null;
  const reviewing = revealedHints >= hints.length;
  const tooltip = reviewing
    ? "Review your hints for free"
    : scoreLocked
      ? "Review hints or ask Eve"
      : `Hints cost ${HINT_COST} points each`;

  return (
    <TooltipProvider delayDuration={300}>
      <Dialog onOpenChange={setIsOpen} open={isOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DialogTrigger asChild>
              <button
                className={cn(
                  badgeVariants({ variant: "warning" }),
                  "min-h-11 cursor-pointer px-3 text-xs outline-none transition-colors hover:bg-warning/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
                  "sm:py-1",
                  className
                )}
                type="button"
              >
                <LightbulbIcon data-icon="inline-start" className="mr-1.5 h-3.5 w-3.5" />
                <span>{reviewing ? "Review hints" : `Hint · ${hints.length - revealedHints}`}</span>
              </button>
            </DialogTrigger>
          </TooltipTrigger>
          <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
        <DialogContent className="mx-auto max-h-[90vh] max-w-[95vw] overflow-y-auto sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LightbulbIcon className="h-4 w-4 text-warning" />
              {reviewing ? "Your hints" : "Need a hint?"}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {reviewing
                ? "You can reread these hints for free."
                : scoreLocked
                  ? "Your score is saved. Use any remaining hints for free."
                  : `Each hint costs ${HINT_COST} points. You can reread revealed hints for free.`}
            </DialogDescription>
          </DialogHeader>
          <div aria-live="polite" className="space-y-3 py-4">
            {hints.map((hint, index) => {
              const isRevealed = index < revealedHints;
              const isNext = index === revealedHints;

              return (
                <div
                  className={cn(
                    "rounded-lg border p-3 transition-colors duration-300 motion-reduce:transition-none",
                    isRevealed ? "border-border bg-card" : "border-border bg-inset",
                    isNext && "border-border-strong/50"
                  )}
                  key={hint}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs text-subtle">Hint {index + 1}</span>
                      {isRevealed ? (
                        <Badge variant="secondary">
                          <UnlockIcon className="h-3 w-3" />
                          <span className="hidden sm:inline">Revealed</span>
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          <LockIcon className="h-3 w-3" />
                          <span className="hidden sm:inline">Locked</span>
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div
                    className={cn(
                      "text-sm leading-relaxed transition-[opacity,transform,colors] duration-300 motion-reduce:transition-none",
                      isRevealed ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {isRevealed
                      ? smartQuotes(hint)
                      : isNext
                        ? "Ready when you are"
                        : `Unlocks after hint ${index}`}
                  </div>
                </div>
              );
            })}

            {!reviewing && (
              <div className="pt-2">
                <Button
                  className="w-full"
                  onClick={handleRevealNextHint}
                  size="lg"
                  variant="outline"
                >
                  <LightbulbIcon className="h-4 w-4" data-icon="inline-start" />
                  Reveal hint {revealedHints + 1}
                  {!scoreLocked && <span className="text-subtle">· −{HINT_COST} points</span>}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
