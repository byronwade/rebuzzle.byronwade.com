"use client";

import { type ReactNode, useEffect, useRef } from "react";
import {
  activeEditor,
  subscribeVisualViewportGeometry,
  useVisualViewportFrame,
  type VisualViewportFrame,
} from "@/lib/hooks/useVisualViewport";
import { cn } from "@/lib/utils";

interface VisualViewportShellProps {
  children: ReactNode;
  className?: string;
}

function applyShellGeometry(el: HTMLElement, frame: VisualViewportFrame) {
  const height = Math.max(frame.height, 0);
  const top = frame.top;

  // Prefer transform for the iOS pan offset (compositor-friendly). Height still
  // tracks the visible band. Width stays 100% to avoid sub-pixel horizontal jitter.
  el.style.height = height > 0 ? `${height}px` : "100dvh";
  el.style.transform = top > 0 ? `translate3d(0, ${top}px, 0)` : "none";
  el.style.setProperty("--vv-height", height > 0 ? `${height}px` : "100dvh");
}

/**
 * Pins children to the *visual* viewport.
 *
 * Geometry is written directly to the DOM on rAF (no React re-render per VV
 * tick). React only re-renders when keyboard open/compact latches flip.
 *
 * @see https://developer.chrome.com/blog/viewport-resize-behavior
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Visual_Viewport_API
 */
export function VisualViewportShell({ children, className }: VisualViewportShellProps) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useVisualViewportFrame();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // The fresh puzzle is centred. Measure once on focus, before the first resize.
    // Spend the empty space below the answer before moving the answer itself.
    let restingBottom = 0;
    let tabHeight = 0;
    let row: HTMLElement | null = null;
    const rememberAnswer = () => {
      const answer = activeEditor()?.closest<HTMLElement>(".answer-bar");
      if (!answer || !el.contains(answer) || el.hasAttribute("data-typing")) return;
      row = answer;
      restingBottom = Math.round(answer.getBoundingClientRect().bottom);
      tabHeight = el.querySelector<HTMLElement>(".tab-bar")?.offsetHeight ?? 0;
    };
    rememberAnswer();
    el.addEventListener("focusin", rememberAnswer);
    const unsubscribe = subscribeVisualViewportGeometry((next) => {
      applyShellGeometry(el, next);
      const editor = activeEditor();
      if (!row?.isConnected || (editor && !row.contains(editor)) || !next.keyboardRise) {
        el.removeAttribute("data-typing");
        return;
      }
      // Leave the tabs alone for browser toolbar changes. Once the keyboard
      // takes their place, reclaim those pixels without moving the field.
      el.dataset.typing = next.isKeyboardOpen ? "keyboard" : "adjusting";
      const available = next.height - (next.isKeyboardOpen ? 0 : tabHeight);
      el.style.setProperty("--answer-space", `${Math.max(10, available - restingBottom)}px`);
    });
    return () => {
      el.removeEventListener("focusin", rememberAnswer);
      unsubscribe();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        // Full height from the first HTML, or the board jumps when the script starts.
        "visual-viewport-shell fixed top-0 left-0 flex h-dvh w-full flex-col overflow-hidden bg-background",
        frame.isLayoutCompact && "keyboard-open",
        className
      )}
      data-keyboard={frame.isLayoutCompact ? "open" : frame.isKeyboardOpen ? "opening" : "closed"}
    >
      {children}
    </div>
  );
}
