"use client";

import { useEffect, useSyncExternalStore } from "react";
import { acquireDocumentScrollLock, releaseDocumentScrollLock } from "@/lib/document-scroll-lock";

export interface VisualViewportFrame {
  /** visualViewport.offsetTop — iOS pans this when the keyboard opens */
  top: number;
  /** visualViewport.height — visible area above the keyboard */
  height: number;
  width: number;
  /** Layout-viewport overlap under the keyboard (≈0 when resizes-content works) */
  keyboardInset: number;
  /** Height lost to a keyboard, including browsers that resize the layout itself. */
  keyboardRise: number;
  /** True once the keyboard meaningfully reduces the available height. */
  isKeyboardOpen: boolean;
  /**
   * True only after the keyboard is mostly open. Use this for structural UI
   * (hide chrome, compact puzzle) so mid-animation threshold flips don't thrash layout.
   */
  isLayoutCompact: boolean;
}

const OPEN_ENTER = 96;
const OPEN_EXIT = 40;
const COMPACT_ENTER = 140;
const COMPACT_EXIT = 60;

const EMPTY_FRAME: VisualViewportFrame = {
  top: 0,
  height: 0,
  width: 0,
  keyboardInset: 0,
  keyboardRise: 0,
  isKeyboardOpen: false,
  isLayoutCompact: false,
};

let cachedFrame: VisualViewportFrame = EMPTY_FRAME;
let openLatched = false;
let compactLatched = false;
let rafId = 0;
let listening = false;
let restHeight = 0;
let restWidth = 0;
let settling = 0;
let touch = false;
const listeners = new Set<() => void>();
const geometryListeners = new Set<(frame: VisualViewportFrame) => void>();

/** Match fields that can actually bring up a software keyboard. */
export function activeEditor(): HTMLElement | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el.inputMode === "none") return null;
  if (el.isContentEditable) return el;
  if (el instanceof HTMLTextAreaElement) return el.readOnly ? null : el;
  if (
    el instanceof HTMLInputElement &&
    !el.readOnly &&
    /^(text|email|tel|url|password|search|number)$/.test(el.type)
  )
    return el;
  return null;
}

function measureRaw(): Omit<VisualViewportFrame, "isKeyboardOpen" | "isLayoutCompact"> {
  if (typeof window === "undefined") {
    return EMPTY_FRAME;
  }

  const vv = window.visualViewport;
  const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
  const layoutWidth = document.documentElement.clientWidth || window.innerWidth;

  // Let pinch zoom pan the page normally. It is not a keyboard resize.
  const zoomed = vv && Math.abs(vv.scale - 1) > 0.01;
  const top = vv && !zoomed ? Math.round(vv.offsetTop) : 0;
  const height = vv && !zoomed && vv.height > 0 ? Math.round(vv.height) : layoutHeight;
  const width = vv && !zoomed ? Math.round(vv.width) : layoutWidth;
  const keyboardInset = Math.max(0, layoutHeight - height - top);

  // With interactive-widget=resizes-content both heights shrink together.
  // Retain the last unfocused height across field handoffs, but never carry a
  // portrait baseline into landscape or interpret desktop resizing as typing.
  const editing = activeEditor() !== null || (openLatched && settling !== 0);
  if (!editing || !restHeight) {
    restWidth = layoutWidth;
    restHeight = layoutHeight;
  } else if (Math.abs(layoutWidth - restWidth) > 32) {
    // Rotating a phone mid-guess can deliver only the already-shrunken landscape
    // layout. In a quarter turn the previous width is the new resting height.
    // Allow for the address bar, but discard the baseline on split-view resize.
    const rotated = touch && openLatched && Math.abs(layoutWidth - restHeight) <= OPEN_ENTER;
    restHeight = rotated ? Math.max(layoutHeight, restWidth) : layoutHeight;
    restWidth = layoutWidth;
  }
  const visibleLoss = Math.max(layoutHeight, touch ? restHeight : 0) - height;
  const keyboardRise = editing && !zoomed ? Math.max(0, visibleLoss) : 0;
  return { top, height, width, keyboardInset, keyboardRise };
}

function withLatches(
  raw: Omit<VisualViewportFrame, "isKeyboardOpen" | "isLayoutCompact">
): VisualViewportFrame {
  const signal = raw.keyboardRise;

  if (openLatched) {
    openLatched = signal > OPEN_EXIT;
  } else {
    openLatched = signal > OPEN_ENTER;
  }

  if (compactLatched) {
    compactLatched = signal > COMPACT_EXIT;
  } else {
    compactLatched = signal > COMPACT_ENTER;
  }

  return {
    ...raw,
    isKeyboardOpen: openLatched,
    isLayoutCompact: compactLatched,
  };
}

function publish(next: VisualViewportFrame) {
  // Geometry listeners always get the latest pixels (DOM writes, no React).
  // React subscribers only wake when latches flip — per-frame height ticks
  // must not re-render GameBoard/Header or the keyboard feels like jelly.
  const latchChanged =
    cachedFrame.isKeyboardOpen !== next.isKeyboardOpen ||
    cachedFrame.isLayoutCompact !== next.isLayoutCompact;
  cachedFrame = next;
  for (const listener of geometryListeners) {
    listener(next);
  }
  if (latchChanged) {
    for (const listener of listeners) {
      listener();
    }
  }
}

function flush() {
  rafId = 0;
  publish(withLatches(measureRaw()));
}

function scheduleFlush() {
  if (rafId !== 0) return;
  rafId = window.requestAnimationFrame(flush);
}

function onFocusChange() {
  if (!activeEditor() && !openLatched && !settling) return;
  scheduleFlush();
  window.clearTimeout(settling);
  // Preserve the baseline while the system keyboard changes responder or closes.
  settling = window.setTimeout(() => {
    settling = 0;
    scheduleFlush();
  }, 360);
}

function startListening() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  touch = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
  const vv = window.visualViewport;
  vv?.addEventListener("resize", scheduleFlush);
  vv?.addEventListener("scroll", scheduleFlush);
  window.addEventListener("resize", scheduleFlush);
  document.addEventListener("focusin", onFocusChange);
  document.addEventListener("focusout", onFocusChange);
  flush();
}

function stopListening() {
  if (!listening || typeof window === "undefined") return;
  if (listeners.size > 0 || geometryListeners.size > 0) return;
  listening = false;
  const vv = window.visualViewport;
  vv?.removeEventListener("resize", scheduleFlush);
  vv?.removeEventListener("scroll", scheduleFlush);
  window.removeEventListener("resize", scheduleFlush);
  document.removeEventListener("focusin", onFocusChange);
  document.removeEventListener("focusout", onFocusChange);
  window.clearTimeout(settling);
  settling = restHeight = restWidth = 0;
  openLatched = compactLatched = false;
  cachedFrame = EMPTY_FRAME;
  if (rafId !== 0) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function subscribe(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  startListening();
  return () => {
    listeners.delete(onStoreChange);
    stopListening();
  };
}

/**
 * Subscribe to geometry updates without React re-renders.
 * VisualViewportShell uses this to write top/height on the compositor path.
 */
export function subscribeVisualViewportGeometry(
  onFrame: (frame: VisualViewportFrame) => void
): () => void {
  startListening();
  geometryListeners.add(onFrame);
  onFrame(cachedFrame);
  return () => {
    geometryListeners.delete(onFrame);
    stopListening();
  };
}

/**
 * Sync layout to the Visual Viewport.
 *
 * Both panning visual viewports and resizing layout viewports use the same
 * visible band. Page forms subscribe to geometry without acquiring this lock.
 *
 * Geometry is rAF-coalesced and rounded; structural `isLayoutCompact` uses a
 * higher hysteresis threshold so chrome/puzzle don't thrash mid-animation.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Visual_Viewport_API
 */
export function useVisualViewportFrame(): VisualViewportFrame {
  const frame = useSyncExternalStore(
    subscribe,
    () => cachedFrame,
    () => EMPTY_FRAME
  );

  // Soft lock: hide document scroll chrome while the OSK is up.
  // Ref-counted so VisualViewportShell + KeyboardAwareLayout don't leave
  // html/body overflow:hidden after stacked unmount (signup couldn't scroll).
  useEffect(() => {
    if (!frame.isKeyboardOpen) return;
    acquireDocumentScrollLock();
    return () => {
      releaseDocumentScrollLock();
    };
  }, [frame.isKeyboardOpen]);

  return frame;
}
