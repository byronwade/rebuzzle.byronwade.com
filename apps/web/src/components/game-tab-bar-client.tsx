"use client";

import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { AppLink as Link } from "@/components/AppLink";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GAME_MENU, isMenuItemActive, MORE_LINKS } from "@/lib/game-menu";
import { usePathname } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Four modes fit a thumb's reach; the rest move into More with the small print.
const TAB_ITEMS = GAME_MENU.slice(0, 4);
const MORE_ITEMS = GAME_MENU.slice(4);

/**
 * Phone game menu: a bottom tab bar, the pattern every mobile game and
 * Duolingo use, in place of a header nav and a footer. It drops away while
 * the keyboard is up on the play screen (see `.tab-bar` in globals.css).
 */
export function GameTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_ITEMS.some(({ href }) => isMenuItemActive(pathname, href));

  return (
    <nav aria-label="Game menu" className="tab-bar lg:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 px-2 max-[360px]:gap-0 max-[360px]:px-1">
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                aria-current={isMenuItemActive(pathname, item.href) ? "page" : undefined}
                className="tab-bar-item"
                href={item.href}
              >
                {item.href === "/" ? (
                  <svg
                    aria-hidden
                    className="size-[22px]"
                    fill="none"
                    viewBox="0 0 28 28"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="2.4"
                  >
                    <path d="M6 20 4 9Q3 5.5 7 5l9-1.5" />
                    <rect x="9" y="8" width="15" height="16" rx="4" />
                    <path
                      d="M15 12.3 20.5 16 15 19.7Z"
                      fill={pathname === "/" ? "#ffc73d" : "currentColor"}
                      stroke="none"
                    />
                  </svg>
                ) : (
                  <Icon aria-hidden className="size-5" />
                )}
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Popover onOpenChange={setMoreOpen} open={moreOpen}>
            <PopoverTrigger asChild>
              <button
                aria-current={moreActive ? "page" : undefined}
                className="tab-bar-item w-full"
                type="button"
              >
                <Ellipsis aria-hidden className="size-5" />
                <span>More</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-2" side="top" sideOffset={10}>
              {MORE_ITEMS.map(({ href, label, icon: Icon }) => (
                <Link
                  aria-current={isMenuItemActive(pathname, href) ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-md px-2.5 font-medium text-sm transition-colors hover:bg-muted",
                    isMenuItemActive(pathname, href) && "bg-muted"
                  )}
                  href={href}
                  key={href}
                  onClick={() => setMoreOpen(false)}
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                </Link>
              ))}
              <ul className="mt-1 grid grid-cols-2 gap-0.5 border-border border-t pt-2">
                {MORE_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      className="flex min-h-11 items-center rounded-md px-2.5 py-1.5 text-muted-foreground text-sm transition-colors hover:bg-muted hover:text-foreground"
                      href={link.href}
                      onClick={() => setMoreOpen(false)}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        </li>
      </ul>
    </nav>
  );
}
