"use client";

import { ChevronDown, User } from "lucide-react";
import { type ComponentType, type ReactElement, useRef, useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";

type UserMenuProps = {
  isAuthenticated: boolean;
  compact?: boolean;
};

const loadMenu = () => import("./account-dropdown");
const warmMenu = () => void loadMenu().catch(() => {});

export function UserMenu({ isAuthenticated, compact = false }: UserMenuProps) {
  const { user, isLoading, isGuest } = useAuth();
  const [Menu, setMenu] = useState<ComponentType<{
    isAuthenticated: boolean;
    trigger: ReactElement;
  }> | null>(null);
  const [opening, setOpening] = useState(false);
  const request = useRef(0);
  const avatar = user && (isGuest || isAuthenticated) ? generateAvatarProps(user.username) : null;
  const open = async () => {
    if (opening) return;
    const id = ++request.current;
    setOpening(true);
    try {
      const panel = await loadMenu();
      if (id === request.current) setMenu(() => panel.default);
    } catch {
      if (id === request.current)
        toast({
          title: "Couldn’t open your account menu",
          description: "Check your connection and try again.",
        });
    } finally {
      if (id === request.current) setOpening(false);
    }
  };

  const cancel = () => {
    request.current++;
    setOpening(false);
  };
  // Ship a working, server-rendered key. Only load the menu and theme picker on intent.
  const trigger = (
    <Button
      aria-label={
        isLoading ? "Loading account menu" : isGuest && user ? "Guest account menu" : "Account menu"
      }
      className={cn(
        compact ? "play-key p-0" : "group h-8 gap-1.5 rounded-full border pr-2 pl-1",
        !compact &&
          (isGuest
            ? "border-warning/40 border-dashed hover:bg-warning/10"
            : "border-border bg-card hover:bg-muted"),
        opening && "cursor-progress opacity-70"
      )}
      disabled={isLoading}
      size={compact ? "icon" : "sm"}
      variant="ghost"
      {...(!Menu && {
        "aria-haspopup": "menu" as const,
        "aria-expanded": false,
        "aria-busy": opening,
        onFocus: warmMenu,
        onPointerEnter: warmMenu,
        onBlur: cancel,
        onClick: () => void open(),
        onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
          if (event.key === "Escape") cancel();
          if (event.key === "ArrowDown") {
            event.preventDefault();
            void open();
          }
        },
      })}
    >
      {avatar ? (
        <Avatar className="h-6 w-6 ring-0">
          <AvatarFallback className={cn(getAvatarClassName(avatar), "text-xs font-medium")}>
            {avatar.initials}
          </AvatarFallback>
        </Avatar>
      ) : (
        <User aria-hidden className="size-[18px]" />
      )}
      {!compact && (
        <ChevronDown
          aria-hidden
          className="h-3.5 w-3.5 text-subtle transition-transform group-data-[state=open]:rotate-180"
        />
      )}
    </Button>
  );

  return Menu ? <Menu isAuthenticated={isAuthenticated} trigger={trigger} /> : trigger;
}
