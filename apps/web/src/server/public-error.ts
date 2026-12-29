import { isNotFound, isRedirect } from "@tanstack/react-router";

/**
 * What the browser may know about a page that failed to load. The framework sends it the
 * error's message, in production too, and a database error's message names the database's host.
 */
export function publicError(error: unknown): unknown {
  if (isNotFound(error) || isRedirect(error)) return error;
  console.error("[page data]", error);
  return new Error("This page’s data didn’t load.");
}
