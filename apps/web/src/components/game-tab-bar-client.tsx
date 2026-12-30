"use client";

import { AppLink as Link } from "@/components/AppLink";
import { isPrimaryTabActive, PRIMARY_TABS } from "@/lib/game-menu";
import { usePathname } from "@/lib/navigation";

function TabIcon({ href }: { href: string; active: boolean }) {
  const accent = "currentColor";
  if (href === "/") {
    return (
      <svg
        aria-hidden
        className="size-[22px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.4"
        viewBox="0 0 28 28"
      >
        <path d="M6 20 4 9Q3 5.5 7 5l9-1.5" />
        <rect height="16" rx="4" width="15" x="9" y="8" />
        <path d="M15 12.3 20.5 16 15 19.7Z" fill={accent} stroke="none" />
      </svg>
    );
  }
  if (href === "/journey") {
    return (
      <svg
        aria-hidden
        className="size-[22px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.4"
        viewBox="0 0 28 28"
      >
        <path d="M7 23h13c6 0 6-7 0-7h-9c-6 0-6-7 0-7h4V3" />
        <circle cx="4.5" cy="23" fill={accent} r="2.5" stroke="none" />
        <path d="M15 2 25 5.8 15 10Z" fill={accent} stroke="none" />
      </svg>
    );
  }
  if (href === "/community") {
    return (
      <svg
        aria-hidden
        className="size-[22px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.3"
        viewBox="0 0 28 28"
      >
        <rect height="12" rx="3.5" width="12" x="3.5" y="11" />
        <rect height="12" rx="3.5" width="12" x="12.5" y="5" />
        <circle cx="18.5" cy="11" fill={accent} r="2.3" stroke="none" />
      </svg>
    );
  }
  if (href === "/leaderboard") {
    return (
      <svg
        aria-hidden
        className="size-[22px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.3"
        viewBox="0 0 28 28"
      >
        <path d="M3.5 23h21" />
        <rect height="8" rx="1.5" width="5.5" x="4.5" y="15" />
        <rect height="13" rx="1.5" width="6" x="11" y="10" />
        <rect height="6" rx="1.5" width="5.5" x="18" y="17" />
        <path
          d="M14 3.5 15.6 6.5 18.8 7 16.4 9.1 17 12.2 14 10.6 11 12.2 11.6 9.1 9.2 7 12.4 6.5Z"
          fill={accent}
          stroke="none"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      className="size-[22px]"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
      viewBox="0 0 28 28"
    >
      <circle cx="14" cy="8" r="5" />
      <path d="M4 23c0-9.3 20-9.3 20 0Z" />
    </svg>
  );
}

/**
 * Shared 5-tab bottom game bar matching Native iOS (`Play · Journey · Community · Leaders · You`).
 * Auto-hides while the software keyboard is open on the play screen (see `.tab-bar` in globals.css).
 */
export function GameTabBar() {
  const pathname = usePathname();

  return (
    <nav aria-label="Game menu" className="tab-bar lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 max-[360px]:gap-0 max-[360px]:px-1">
        {PRIMARY_TABS.map((item) => {
          const active = isPrimaryTabActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                aria-current={active ? "page" : undefined}
                className="tab-bar-item"
                href={item.href}
              >
                <TabIcon active={active} href={item.href} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
