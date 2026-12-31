"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useIsClient } from "@/lib/hooks/use-is-client";

interface SingleLineAnswerProps {
  mode: "practice" | "community";
  busy: boolean;
  disabled?: boolean;
  /** Return true to clear the submitted draft for another turn. */
  onGuess: (guess: string) => Promise<boolean>;
}

export function SingleLineAnswer({ mode, busy, disabled, onGuess }: SingleLineAnswerProps) {
  const field = useRef<HTMLInputElement>(null);
  const edits = useRef(0);
  const sending = useRef(false);
  const practice = mode === "practice";
  // An enabled submit button would navigate on Enter before React takes over.
  // Leave the native input editable, including while the scripts are loading.
  const ready = useIsClient();
  const waiting = busy || !ready;

  async function submit() {
    const input = field.current;
    if (!input || disabled || waiting || sending.current) return;
    const guess = input.value.trim();
    if (!guess) input.focus();
    const revision = edits.current;
    sending.current = true;
    try {
      const clearDraft = await onGuess(guess);
      // A player can clear and retype the same word while waiting for a reply.
      if (clearDraft && field.current === input && edits.current === revision) input.value = "";
    } finally {
      sending.current = false;
    }
  }

  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-2"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <input
        aria-label={practice ? "Practice answer" : "Your answer"}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        className="min-h-[44px] min-w-0 flex-1 touch-manipulation rounded-xl border border-input bg-inset px-3 text-[16px] text-foreground focus-ring"
        data-testid={practice ? "practiceAnswerField" : undefined}
        disabled={disabled}
        enterKeyHint="send"
        maxLength={200}
        name="answer"
        onInput={() => {
          edits.current++;
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.ctrlKey || event.metaKey) &&
            !event.nativeEvent.isComposing &&
            event.keyCode !== 229
          ) {
            event.preventDefault();
            if (!event.repeat) void submit();
          }
        }}
        placeholder={practice ? "Write your guess…" : "Type your answer…"}
        ref={field}
        spellCheck={false}
        type="text"
      />
      <Button
        aria-busy={waiting}
        className="mb-0.5 min-w-24 px-3 disabled:aria-busy:opacity-100"
        data-testid={practice ? "checkPracticeAnswer" : undefined}
        disabled={disabled || waiting}
        onMouseDown={(event) => {
          // Keep the keyboard up without suppressing the click WebKit sends after a tap.
          if (document.activeElement === field.current) event.preventDefault();
        }}
        type="submit"
        variant="brand"
      >
        {practice ? "Check" : "Guess"}
        {waiting ? (
          <Loader2 aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : (
          <ArrowRight aria-hidden />
        )}
      </Button>
    </form>
  );
}
