import {
  Archive,
  BookMarked,
  BookOpen,
  Compass,
  Gamepad2,
  type LucideIcon,
  Palette,
  Trophy,
  User,
  Users,
} from "lucide-react";

export interface GameMenuItem {
  href: string;
  label: string;
  caption: string;
  icon: LucideIcon;
}

/** Shared 5-tab navigation across Web and Native iOS: Play · Journey · Community · Leaders · You. */
export const PRIMARY_TABS: GameMenuItem[] = [
  { href: "/", label: "Play", caption: "Today’s puzzle", icon: Gamepad2 },
  { href: "/journey", label: "Journey", caption: "Levels, streak and medals", icon: Compass },
  { href: "/community", label: "Community", caption: "Player-made puzzles", icon: Users },
  { href: "/leaderboard", label: "Leaders", caption: "Leaderboard", icon: Trophy },
  { href: "/you", label: "You", caption: "Account and reminders", icon: User },
];

/** The full desktop game menu: the 5 shared tabs plus direct creation & study tools. */
export const GAME_MENU: GameMenuItem[] = [
  ...PRIMARY_TABS,
  { href: "/archive", label: "Archive", caption: "Past daily practice", icon: Archive },
  { href: "/journal", label: "Journal", caption: "Your aha collection", icon: BookMarked },
  { href: "/studio", label: "Studio", caption: "Make a puzzle", icon: Palette },
  { href: "/how-it-works", label: "How to play", caption: "Rules and scoring", icon: BookOpen },
];

export function isMenuItemActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Highlights the parent primary tab even on sub-routes (matching iOS tab stacks). */
export function isPrimaryTabActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/" || pathname.startsWith("/game-over");
  if (href === "/journey") {
    return (
      isMenuItemActive(pathname, "/journey") ||
      isMenuItemActive(pathname, "/achievements") ||
      isMenuItemActive(pathname, "/journal") ||
      isMenuItemActive(pathname, "/archive")
    );
  }
  if (href === "/community") {
    return (
      isMenuItemActive(pathname, "/community") ||
      isMenuItemActive(pathname, "/studio") ||
      pathname.startsWith("/u/")
    );
  }
  if (href === "/you") {
    return (
      isMenuItemActive(pathname, "/you") ||
      isMenuItemActive(pathname, "/profile") ||
      isMenuItemActive(pathname, "/settings")
    );
  }
  return isMenuItemActive(pathname, href);
}

/** Secondary pages: reading, guides and legal. */
export const MORE_LINKS: { href: string; label: string; signedOutOnly?: boolean }[] = [
  { href: "/blog", label: "Blog" },
  { href: "/rebuzzle-vs-wordle", label: "Rebuzzle vs Wordle" },
  { href: "/puzzles/rebus", label: "Rebus puzzles" },
  { href: "/puzzles/logic-grid", label: "Logic grids" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/feed.xml", label: "RSS" },
  { href: "https://github.com/sponsors/byronwade", label: "Sponsor" },
];
