"use client";

import { useRouterState } from "@tanstack/react-router";

/**
 * A thin line along the top while the next page loads. The old page stays on screen until
 * then, so on a slow connection a tap would otherwise seem to do nothing.
 */
export function PageProgress() {
  const loading = useRouterState({ select: (state) => state.isLoading });
  return loading ? (
    <div aria-label="Loading page" className="page-progress" role="progressbar" />
  ) : null;
}
