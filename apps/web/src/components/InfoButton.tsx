"use client";

import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { gameSettings, scoringConfig } from "@/lib/gameSettings";
import { useIsClient } from "@/lib/hooks/use-is-client";
import { getPuzzleQuestion } from "@/lib/puzzle-questions";
import { cn } from "@/lib/utils";

interface InfoButtonProps {
  className?: string;
  puzzleType?: string;
}

export function InfoButton({ className, puzzleType }: InfoButtonProps) {
  const [showInfoDialog, setShowInfoDialog] = useState(false);
  const isMounted = useIsClient();
  if (!isMounted) {
    return null;
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label="Show game instructions and information"
            className={cn(
              "play-key relative text-muted-foreground hover:text-foreground",
              className
            )}
            onClick={() => setShowInfoDialog(true)}
            size="icon"
            variant="ghost"
          >
            <CircleHelp aria-hidden="true" className="h-5 w-5" data-icon="inline-end" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>How to play</TooltipContent>
      </Tooltip>

      <Dialog onOpenChange={setShowInfoDialog} open={showInfoDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>How to play</DialogTitle>
            <DialogDescription>
              One daily puzzle. {gameSettings.maxAttempts} guesses for points.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 pt-2">
            <ol className="list-outside list-decimal space-y-2 pl-5 text-sm leading-6 marker:text-subtle">
              <li>Work out the word or phrase the puzzle stands for.</li>
              <li>
                Type an answer and press Enter. A warm or close mark means you’re on the right
                track.
              </li>
              <li>
                Stuck? Reveal a hint. Each one costs {scoringConfig.hints.penaltyPerHint} points.
              </li>
              <li>Out of scored guesses? Keep solving for your streak, or reveal the answer.</li>
              <li>A new puzzle unlocks at your local midnight.</li>
            </ol>
            <section className="space-y-2 rounded-lg border border-border bg-inset p-4">
              <h3 className="font-medium text-sm">A good first move</h3>
              <p className="text-muted-foreground text-sm leading-6">
                {puzzleType === "rebus"
                  ? "Look at what repeats, what’s missing and where each clue sits. Then say it out loud."
                  : getPuzzleQuestion(puzzleType)}
              </p>
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
