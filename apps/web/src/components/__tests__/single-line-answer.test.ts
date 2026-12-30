import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SingleLineAnswer } from "../SingleLineAnswer";

describe("answer entry before hydration", () => {
  it.each(["practice", "community"] as const)(
    "accepts typing on %s boards without letting Enter post to the page",
    (mode) => {
      const html = renderToStaticMarkup(
        createElement(SingleLineAnswer, { mode, busy: false, onGuess: async () => true })
      );
      const input = html.match(/<input\b[^>]*>/)?.[0] ?? "";
      const key = html.match(/<button\b[^>]*>/)?.[0] ?? "";
      expect(input).toContain('name="answer"');
      expect(input).not.toMatch(/\s(?:disabled|readonly)=/i);
      // Browsers can implicitly submit a single-input form even with no button.
      expect(key).toContain('type="submit"');
      expect(key).toContain('disabled=""');
      expect(key).toContain('aria-busy="true"');
      expect(html).toContain(mode === "practice" ? "Check" : "Guess");
    }
  );
});
