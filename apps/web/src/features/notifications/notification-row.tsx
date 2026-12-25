"use client";

import { BookOpen, Megaphone, MessageSquare, ShieldCheck, WalletCards, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { relativeTime } from "@/features/comments/strings";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { markRead } from "./store";
import { notificationStrings } from "./strings";
import { safeHref, type Category, type Notification } from "./types";

const ICONS: Record<Category, LucideIcon> = { account: WalletCards, study: BookOpen, news: Megaphone, community: MessageSquare, staff: ShieldCheck };

// Một dòng thông báo, dùng ở chuông và ở trang Thông báo. Bấm là đánh dấu đã đọc và mở trang của nó (nếu có).
export function NotificationRow({ item, locale, onOpen, className }: { item: Notification; locale: Locale; onOpen: (item: Notification) => void; className?: string }) {
  const Icon = ICONS[item.category] ?? Megaphone;
  const href = safeHref(item.href);
  const classes = cn("flex w-full min-w-0 items-start gap-3 rounded-lg p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", (href || !item.read) && "cursor-pointer hover:bg-item-hover", className);
  const open = () => {
    if (!item.read) void markRead(item.id);
    onOpen(item);
  };
  const content = (
    <>
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={cn("line-clamp-2 text-ui wrap-anywhere", item.read ? "text-muted-foreground" : "font-medium text-foreground")}>{item.title}</span>
        {item.body && <span className="mt-0.5 line-clamp-2 text-sm wrap-anywhere text-muted-foreground">{item.body}</span>}
        <time dateTime={item.createdAt} className="mt-1 block text-xs text-muted-foreground">
          {relativeTime(item.createdAt, locale)}
        </time>
      </span>
      {/* Chỗ của chấm luôn giữ, đọc xong chữ không xô. */}
      <span className="mt-1.5 size-2 shrink-0">
        {!item.read && (
          <span className="block size-2 rounded-full bg-primary">
            <span className="sr-only">{notificationStrings(locale).isUnread}</span>
          </span>
        )}
      </span>
    </>
  );
  return href ? (
    <Link href={href} prefetch={false} className={classes} onClick={open}>
      {content}
    </Link>
  ) : (
    <button type="button" className={classes} onClick={open}>
      {content}
    </button>
  );
}
