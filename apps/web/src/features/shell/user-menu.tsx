"use client";

import { Code2, LogOut } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { ViewAsMenuItems } from "./view-as";

export type UserMenuLabels = { signIn: string; signUp: string; signUpShort: string; signOut: string; loginHref: string; signupHref: string };

// Chưa đăng nhập: nút chính "Đăng ký miễn phí" (điện thoại: "Đăng ký", luôn có chữ) và link chữ "Đăng nhập" (từ sm).
// Đang hỏi /api/me: ô xám cỡ avatar nhấp nháy. Đã đăng nhập: avatar và menu.
export function UserMenu({ locale, labels }: { locale: Locale; labels: UserMenuLabels }) {
  const { user, isLoading } = useCurrentUser();
  if (isLoading) return <div className="ml-1 size-9 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none" aria-hidden="true" />;
  if (!user) {
    return (
      <div className="ml-1 flex items-center gap-1">
        <a href={labels.loginHref} className="inline-flex h-9 items-center px-2.5 text-ui font-semibold text-foreground underline-offset-4 hover:underline max-sm:hidden">
          {labels.signIn}
        </a>
        <Button asChild size="sm" className="px-3 sm:px-3.5">
          <a href={labels.signupHref}>
            <span className="sm:hidden">{labels.signUpShort}</span>
            <span className="max-sm:hidden">{labels.signUp}</span>
          </a>
        </Button>
      </div>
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
