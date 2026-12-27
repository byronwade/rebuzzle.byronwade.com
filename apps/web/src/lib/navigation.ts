import { useRouterState, useRouter as useTanStackRouter } from "@tanstack/react-router";
import { useMemo } from "react";

export { notFound } from "@tanstack/react-router";

export function usePathname() {
  return useRouterState({ select: (state) => state.location.pathname });
}

export function useSearchParams() {
  const search = useRouterState({ select: (state) => state.location.searchStr });
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useRouter() {
  const router = useTanStackRouter();
  return useMemo(
    () => ({
      push: (href: string) => router.navigate({ href }),
      replace: (href: string) => router.navigate({ href, replace: true }),
      refresh: () => router.invalidate(),
      back: () => router.history.back(),
    }),
    [router]
  );
}
