import { Link } from "@tanstack/react-router";
import type { AnchorHTMLAttributes } from "react";
export type AppLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  replace?: boolean;
  scroll?: boolean;
};
/** Intentional navigation only. Avoid viewport prefetch storms. */
export function AppLink({ href, scroll, ...props }: AppLinkProps) {
  return <Link {...props} to={href} preload={false} resetScroll={scroll !== false} />;
}
