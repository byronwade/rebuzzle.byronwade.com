"use client";

import {
  Eye,
  FlaskConical,
  Gamepad2,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  Settings,
  User,
} from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { generateAvatarProps, getAvatarClassName } from "@/lib/avatar";
import { useRouter } from "@/lib/navigation";
import { useAuth } from "./AuthProvider";
import { RebuzzleLogo } from "./brand/RebuzzleLogo";

export default function AdminHeader() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (response.ok) {
        localStorage.removeItem("guestMode");
        window.location.href = "/";
      } else {
        console.error("Logout failed:", await response.text());
      }
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const avatarProps = user ? generateAvatarProps(user.username) : null;

  return (
    <header className="w-full border-border border-b bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-6">
        {/* Logo and Title */}
        <div className="flex items-center gap-4">
          <Link className="flex items-center gap-2 transition-opacity hover:opacity-80" href="/">
            <RebuzzleLogo size="sm" />
            <span className="font-semibold text-muted-foreground text-sm tracking-[-0.02em]">
              Admin
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin">
                <LayoutDashboard data-icon="inline-start" className="mr-2 h-4 w-4" /> Dashboard
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin/benchmark-review">
                <FlaskConical data-icon="inline-start" className="mr-2 h-4 w-4" /> Benchmark QA
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin/icon-recognition">
                <Eye data-icon="inline-start" className="mr-2 h-4 w-4" /> Icon Panel
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin/generated-assets">
                <Images data-icon="inline-start" className="mr-2 h-4 w-4" /> Asset Registry
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href="/admin/puzzle-playtests">
                <Gamepad2 data-icon="inline-start" className="mr-2 h-4 w-4" /> Playtests
              </Link>
            </Button>
          </nav>
        </div>

        {/* User Menu */}
        <div className="flex items-center gap-3">
          {isLoading && (
            <Button disabled size="sm" variant="outline">
              <Avatar className="h-6 w-6">
                <AvatarFallback>...</AvatarFallback>
              </Avatar>
            </Button>
          )}
          {!isLoading && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  aria-label="Account menu"
                  className="flex items-center gap-2"
                  size="sm"
                  variant="outline"
                >
                  <Avatar className="h-6 w-6">
                    {avatarProps && (
                      <AvatarFallback className={getAvatarClassName(avatarProps)}>
                        {avatarProps.initials}
                      </AvatarFallback>
                    )}
                  </Avatar>
                  <span className="hidden sm:inline">{user.username}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="font-medium text-sm leading-none">{user.username}</p>
                    {user.email && (
                      <p className="text-muted-foreground text-xs leading-none">{user.email}</p>
                    )}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem className="cursor-pointer" onClick={() => router.push("/")}>
                    <Home data-icon="inline-start" className="mr-2 h-4 w-4" />
                    <span>Back to App</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onClick={() => router.push("/profile")}
                  >
                    <User data-icon="inline-start" className="mr-2 h-4 w-4" />
                    <span>Profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer"
                    onClick={() => router.push("/settings")}
                  >
                    <Settings data-icon="inline-start" className="mr-2 h-4 w-4" />
                    <span>Settings</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                    onClick={handleLogout}
                  >
                    <LogOut data-icon="inline-start" className="mr-2 h-4 w-4" />
                    <span className="font-semibold">Log Out</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              className="flex items-center gap-2"
              onClick={() => router.push("/login")}
              size="sm"
              variant="outline"
            >
              <Avatar className="h-6 w-6">
                <AvatarFallback>G</AvatarFallback>
              </Avatar>
              <span className="hidden sm:inline">Sign In</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
