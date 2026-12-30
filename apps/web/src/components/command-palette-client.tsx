"use client";

import { Medal, Newspaper, Settings, User } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { GAME_MENU } from "@/lib/game-menu";
import { useRouter } from "@/lib/navigation";

const PAGES: typeof GAME_MENU = [
  ...GAME_MENU,
  { href: "/achievements", label: "Medals", caption: "All ranks and achievements", icon: Medal },
  { href: "/profile", label: "Profile", caption: "Your level and stats", icon: User },
  { href: "/settings", label: "Settings", caption: "Sound, theme and reminders", icon: Settings },
  { href: "/blog", label: "Blog", caption: "Puzzle solutions", icon: Newspaper },
];

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();

  return (
    <CommandDialog onOpenChange={onOpenChange} open={open}>
      <CommandInput placeholder="Jump to…" />
      <CommandList>
        <CommandEmpty>No matching pages.</CommandEmpty>
        <CommandGroup heading="Go to">
          {PAGES.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.href}
                // So “leaderboard”, “achievements” and “rules” find their page too.
                keywords={[item.caption]}
                onSelect={() => {
                  onOpenChange(false);
                  router.push(item.href);
                }}
                value={item.label}
              >
                <Link
                  className="flex flex-1 items-center gap-2"
                  href={item.href}
                  onClick={() => onOpenChange(false)}
                >
                  <Icon aria-hidden className="h-4 w-4 text-muted-foreground" />
                  <span>{item.label}</span>
                  <span className="ml-auto text-muted-foreground">{item.caption}</span>
                </Link>
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
