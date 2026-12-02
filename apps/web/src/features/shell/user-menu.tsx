"use client";

import { Code2, LogIn, LogOut } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { ViewAsMenuItems } from "./view-as";

export type UserMenuLabels = { signIn: string; signOut: string; loginHref: string };

// Chưa đăng nhập: nút Đăng nhập (sang Google qua Spring Boot). Đã đăng nhập: avatar và menu.
export function UserMenu({ locale, labels }: { locale: Locale; labels: UserMenuLabels }) {
  const { user, isLoading } = useCurrentUser();
  if (isLoading) return <div className="size-9 rounded-full bg-muted" aria-hidden="true" />;
  if (!user) {
    return (
      <Button asChild size="sm" className="ml-1 px-2.5 sm:px-3.5">
        <a href={labels.loginHref} aria-label={labels.signIn}>
          <LogIn className="sm:hidden" />
          <span className="max-sm:hidden">{labels.signIn}</span>
        </a>
      </Button>
    );
  }
  const initials = user.name?.split(/\s+/).map((part) => part[0]).slice(-2).join("") ?? "?";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ml-1 cursor-pointer rounded-full">
        <Avatar className="size-9">
          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate font-medium" title={user.name ?? undefined}>{user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground" title={user.email}>{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link href={localePath(locale, "/me/ide/")} prefetch={false}>
            <Code2 />
            {locale === "vi" ? "Plugin IntelliJ / VS Code" : "IntelliJ / VS Code plugin"}
          </Link>
        </DropdownMenuItem>
        <ViewAsMenuItems locale={locale} />
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
          <LogOut />
          {labels.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
