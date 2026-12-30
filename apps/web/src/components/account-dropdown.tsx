"use client";

import { HelpCircle, Medal, Settings, Trophy, User, Zap } from "lucide-react";
import type { ReactElement } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import { useRouter } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { UserMenuAccountContent } from "./UserMenuAccountContent";
import { VisualThemeMenuItems } from "./VisualThemeMenuItems";

export default function AccountDropdown({
  isAuthenticated,
  trigger,
}: {
  isAuthenticated: boolean;
  trigger: ReactElement;
}) {
  const { user, isGuest } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (response.ok) {
        try {
          localStorage.removeItem("guestMode");
        } catch {
          // The server already signed out this player.
        }
        window.location.href = "/";
      } else {
        console.error("Logout failed:", await response.text());
      }
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (isGuest && user) {
    const avatarProps = generateAvatarProps(user.username);

    return (
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="flex items-center gap-3 px-2 py-3">
            <Avatar className="h-10 w-10">
              <AvatarFallback
                className={cn(getAvatarClassName(avatarProps), "text-sm font-medium")}
              >
                {avatarProps.initials}
              </AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
              <span className="font-medium text-sm">{user.username}</span>
              <span className="flex items-center gap-1 text-warning text-xs">
                <Zap className="h-3 w-3" />
                Guest account
              </span>
            </div>
          </div>
          <DropdownMenuSeparator />
          <div className="space-y-1.5 px-1.5 pb-1.5">
            <Button
              className="h-9 w-full justify-start gap-2"
              onClick={() => router.push("/signup")}
              size="sm"
              variant="secondary"
            >
              <User className="h-4 w-4" data-icon="inline-start" />
              Save my progress
            </Button>
            <button
              className="flex h-8 w-full items-center justify-center rounded-md px-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
              onClick={() => router.push("/login")}
              type="button"
            >
              Already have an account? Sign in
            </button>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => router.push("/achievements")}
            >
              <Medal className="h-4 w-4" />
              Medals
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => router.push("/settings")}
            >
              <Settings className="h-4 w-4" />
              Settings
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
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  if (!(isAuthenticated && user)) {
    return (
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <div className="px-2 py-3">
            <p className="font-medium text-sm">Welcome</p>
            <p className="text-muted-foreground text-xs">Sign in to track your progress</p>
          </div>
          <DropdownMenuSeparator />
          <div className="space-y-1.5 px-1.5 pb-1.5">
            <Button
              className="h-9 w-full justify-start gap-2"
              onClick={() => router.push("/login")}
              size="sm"
              variant="secondary"
            >
              <User className="h-4 w-4" data-icon="inline-start" />
              Sign in
            </Button>
            <button
              className="flex h-8 w-full items-center justify-center rounded-md px-2 text-muted-foreground text-xs transition-colors hover:bg-muted hover:text-foreground"
              onClick={() => router.push("/signup")}
              type="button"
            >
              Create a free account
            </button>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => router.push("/settings")}
            >
              <Settings className="h-4 w-4" />
              Settings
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
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <UserMenuAccountContent
        email={user.email}
        onLogout={() => {
          void handleLogout();
        }}
        username={user.username}
      />
    </DropdownMenu>
  );
}
