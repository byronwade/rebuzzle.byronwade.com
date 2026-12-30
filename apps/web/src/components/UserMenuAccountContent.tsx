"use client";

import {
  Archive,
  BookMarked,
  Compass,
  HelpCircle,
  LogOut,
  Medal,
  PenLine,
  Settings,
  Trophy,
  User,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import { useRouter } from "@/lib/navigation";
import { usePlayerHud } from "@/lib/player-hud";
import { formatNumber } from "@/lib/progression/copy";
import { profilePathForUsername } from "@/lib/ugc/slug";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { VisualThemeMenuItems } from "./VisualThemeMenuItems";

type UserMenuAccountContentProps = {
  username: string;
  email?: string;
  onLogout: () => void;
};

/** Rendered only while the menu is open, so opening it is what asks for the numbers. */
function AccountStats() {
  const { userId } = useAuth();
  const stats = usePlayerHud(userId);
  return (
    <dl className="mx-1 mb-1 grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-inset">
      {[
        { label: "Streak", value: stats?.streak },
        { label: "Level", value: stats?.level },
        { label: "XP", value: stats?.xp },
      ].map(({ label, value }) => (
        <div className="flex flex-col-reverse items-center py-2" key={label}>
          <dt className="text-subtle text-xs">{label}</dt>
          <dd className="font-medium font-mono text-foreground text-sm tabular-nums">
            {value == null ? "–" : formatNumber(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function UserMenuAccountContent({ username, email, onLogout }: UserMenuAccountContentProps) {
  const router = useRouter();
  const avatarProps = generateAvatarProps(username);

  return (
    <DropdownMenuContent align="end" className="w-64">
      <div className="flex items-center gap-3 px-2 py-3">
        <Avatar className="h-10 w-10">
          <AvatarFallback className={cn(getAvatarClassName(avatarProps), "text-sm font-medium")}>
            {avatarProps.initials}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-sm">{username}</span>
          {email ? <span className="truncate text-muted-foreground text-xs">{email}</span> : null}
        </div>
      </div>

      <AccountStats />

      <DropdownMenuSeparator />

      <DropdownMenuLabel>Account</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/you")}>
          <User className="h-4 w-4" />
          You
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/profile")}>
          <User className="h-4 w-4" />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer gap-2"
          onClick={() => router.push(profilePathForUsername(username))}
        >
          <User className="h-4 w-4" />
          Public creator page
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/settings")}>
          <Settings className="h-4 w-4" />
          Settings
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuLabel>Game</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/journey")}>
          <Compass className="h-4 w-4" />
          Journey
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer gap-2"
          onClick={() => router.push("/achievements")}
        >
          <Medal className="h-4 w-4" />
          Medals
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/archive")}>
          <Archive className="h-4 w-4" />
          Puzzle archive
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/journal")}>
          <BookMarked className="h-4 w-4" />
          Journal
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push("/studio")}>
          <PenLine className="h-4 w-4" />
          Studio
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer gap-2"
          onClick={() => router.push("/community")}
        >
          <Users className="h-4 w-4" />
          Community puzzles
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer gap-2"
          onClick={() => router.push("/leaderboard")}
        >
          <Trophy className="h-4 w-4" />
          Leaderboard
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer gap-2"
          onClick={() => router.push("/how-it-works")}
        >
          <HelpCircle className="h-4 w-4" />
          How It Works
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <VisualThemeMenuItems />

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuItem
          className="cursor-pointer gap-2 text-destructive focus:bg-destructive/10 focus:text-destructive"
          onClick={onLogout}
        >
          <LogOut className="h-4 w-4" />
          Log Out
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );
}
