import { useEffect } from "react";
import { activeEditor, subscribeVisualViewportGeometry } from "./useVisualViewport";

/** Keep ordinary pages scrollable. Only the fixed daily game owns a document lock. */
export function useFormKeyboard() {
  useEffect(() => {
    const root = document.documentElement;
    let pending = 0;
    const clear = () => {
      root.removeAttribute("data-form-keyboard");
      root.style.removeProperty("--form-top");
      root.style.removeProperty("--form-height");
      root.style.removeProperty("--form-inset");
    };
    const unsubscribe = subscribeVisualViewportGeometry((frame) => {
      window.cancelAnimationFrame(pending);
      const editor = activeEditor();
      if (!frame.isKeyboardOpen || !editor || editor.closest(".answer-bar")) {
        if (root.hasAttribute("data-form-keyboard")) clear();
        return;
      }
      root.toggleAttribute("data-form-keyboard", true);
      root.style.setProperty("--form-top", `${frame.top}px`);
      root.style.setProperty("--form-height", `${frame.height}px`);
      root.style.setProperty("--form-inset", `${frame.keyboardInset}px`);

      // Measure after the browser has panned and any dialog has resized. Move only
      // the uncovered distance, without competing with the keyboard's animation.
      pending = window.requestAnimationFrame(() => {
        if (editor !== activeEditor()) return;
        if (editor.closest('[role="dialog"], [data-radix-popper-content-wrapper]')) {
          editor.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          return;
        }
        const header = document.querySelector("header.play-chrome")?.getBoundingClientRect();
        const top = Math.max(frame.top, header?.bottom ?? 0) + 12;
        const bottom = frame.top + frame.height - 12;
        const rect = editor.getBoundingClientRect();
        const delta = rect.top < top ? rect.top - top : Math.max(0, rect.bottom - bottom);
        if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: "instant" });
      });
    });
    return () => {
      window.cancelAnimationFrame(pending);
      unsubscribe();
      clear();
    };
  }, []);
}
