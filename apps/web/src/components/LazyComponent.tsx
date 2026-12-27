import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useState } from "react";

/** Split optional editors and charts into independent chunks. */
export default function lazyComponent<P extends object>(
  load: () => Promise<ComponentType<P> | { default: ComponentType<P> }>,
  options: { ssr?: boolean; loading?: () => ReactNode } = {}
) {
  const Component = lazy(async () => {
    const module = await load();
    return { default: "default" in module ? module.default : module };
  });
  // biome-ignore lint/correctness/noComponentHookFactories: Only called at module scope, so the returned component identity stays stable.
  return function LazyComponent(props: P) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const fallback = options.loading?.() ?? null;
    if (options.ssr === false && !mounted) return fallback;
    return (
      <Suspense fallback={fallback}>
        <Component {...props} />
      </Suspense>
    );
  };
}
