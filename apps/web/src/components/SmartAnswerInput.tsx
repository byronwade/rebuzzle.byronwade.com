"use client";

import { ArrowRight, KeyboardOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface SmartAnswerInputProps {
  onSubmit: (answer: string) => Promise<boolean>;
  disabled?: boolean;
  isSubmitting?: boolean;
  className?: string;
}

const MAX_BAR_HEIGHT = 112;
const MIN_BAR_HEIGHT = 44;

/**
 * The answer bar. Correctness is decided only by /api/puzzles/guess.
 */
export function SmartAnswerInput({
  onSubmit,
  disabled = false,
  isSubmitting = false,
  className,
}: SmartAnswerInputProps) {
  const [hasDraft, setHasDraft] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(false);
  const edits = useRef(0);
  const canSubmit = hasDraft && !(disabled || isSubmitting);

  const syncField = useCallback((field: HTMLTextAreaElement) => {
    setHasDraft(field.value.trim().length > 0);
    if (CSS.supports("field-sizing", "content")) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(Math.max(field.scrollHeight, MIN_BAR_HEIGHT), MAX_BAR_HEIGHT)}px`;
  }, []);

  // Keep the browser's live value and selection. The player may have started
  // typing on the server-rendered board before React attached its listeners.
  const attach = useCallback(
    (field: HTMLTextAreaElement | null) => {
      textareaRef.current = field;
      if (field) syncField(field);
    },
    [syncField]
  );

  const submit = async () => {
    const field = textareaRef.current;
    if (!field || disabled || isSubmitting || pending.current) return;
    const answer = field.value.trim();
    if (!answer) return;
    const revision = edits.current;
    pending.current = true;
    try {
      // A newer draft can have exactly the same text as the submitted one.
      if ((await onSubmit(answer)) && textareaRef.current === field && edits.current === revision) {
        field.value = "";
        syncField(field);
      }
    } finally {
      pending.current = false;
    }
  };

  // With a mouse and keyboard, start ready to type. Touch devices wait for a tap so the
  // keyboard doesn't cover the puzzle on load.
  useEffect(() => {
    if (
      !disabled &&
      document.activeElement === document.body &&
      window.matchMedia("(pointer: fine)").matches
    ) {
      textareaRef.current?.focus({ preventScroll: true });
    }
  }, [disabled]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key !== "Enter" ||
      !(e.ctrlKey || e.metaKey) ||
      e.shiftKey ||
      e.altKey ||
      e.nativeEvent.isComposing ||
      e.keyCode === 229
    ) {
      return;
    }
    e.preventDefault();
    if (!e.repeat) void submit();
  };

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "answer-bar flex items-end gap-2 rounded-xl border border-input bg-inset py-1.5 pr-1.5 pl-4 shadow-[var(--shadow-field)]",
          disabled && "opacity-60"
        )}
      >
        <textarea
          name="answer"
          aria-label="Your answer"
          aria-description="Enter starts a new line. Press Control or Command plus Enter to check."
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className={cn(
            "max-h-[112px] min-h-[44px] min-w-0 flex-1 [field-sizing:content] resize-none border-0 bg-transparent py-3 text-base text-foreground outline-none",
            "placeholder:text-subtle focus-visible:shadow-none",
            "touch-manipulation [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            disabled && "cursor-not-allowed"
          )}
          disabled={disabled}
          enterKeyHint="enter"
          inputMode="text"
          onInput={(event) => {
            edits.current++;
            syncField(event.currentTarget);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Type your answer…"
          ref={attach}
          rows={1}
          spellCheck={false}
        />

        <button
          aria-label="Hide keyboard"
          className="answer-hide h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground focus-ring"
          onClick={() => textareaRef.current?.blur()}
          type="button"
        >
          <KeyboardOff aria-hidden className="size-5" />
        </button>
        <button
          aria-label="Submit answer"
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="Check answer (Ctrl or ⌘ + Enter)"
          aria-busy={isSubmitting}
          className={cn(
            "answer-send mb-0.5 flex h-11 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-lg px-4 font-semibold text-sm",
            "bg-brand text-brand-foreground shadow-[var(--shadow-accent)] focus-ring",
            "hover:bg-brand-hover disabled:pointer-events-none disabled:shadow-none"
          )}
          disabled={!canSubmit}
          onClick={() => void submit()}
          onMouseDown={(event) => {
            // Keep focus without canceling pointerdown. WebKit needs that event
            // to synthesize a click from a tap.
            if (document.activeElement === textareaRef.current) event.preventDefault();
          }}
          type="button"
        >
          <span className="answer-label">Check</span>
          {isSubmitting ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2.25} />
          )}
        </button>
      </div>
    </div>
  );
}
