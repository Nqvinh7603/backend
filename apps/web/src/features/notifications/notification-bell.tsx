"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/features/auth/current-user";
import { useLiveEvent } from "@/features/realtime/live-events";
import { localePath, type Locale } from "@/lib/i18n";
import { NotificationRow } from "./notification-row";
import { loadPage, markAllRead, refreshUnread, resetNotifications, useNotificationState } from "./store";
import { notificationStrings } from "./strings";
import { badge, safeHref, type Notification } from "./types";

const POLL_MS = 5 * 60_000;
// Trang thanh toán và bài thi: chuông vẫn đếm nhưng không bật thông báo nổi.
const QUIET = /\/(me\/pro|level-test|admin)(\/|$)/;

// Chuông ở đầu trang (chỉ thành viên). Hiện ngay nhờ sự kiện "notification" (SSE); mất kết nối thì hỏi lại 5 phút một lần khi
// tab đang hiện và mỗi lần quay lại tab. Chưa biết là ai thì giữ sẵn chỗ cho người lần trước là thành viên.
export function NotificationBell({ locale }: { locale: Locale }) {
  const { realUser, isLoading } = useCurrentUser();
  if (!realUser) return isLoading ? <span className="hide-for-guests size-9 shrink-0" aria-hidden="true" /> : null;
  return <MemberBell key={realUser.id} locale={locale} isReadOnly={Boolean(realUser.impersonation)} />;
}

function MemberBell({ locale, isReadOnly }: { locale: Locale; isReadOnly: boolean }) {
  const t = notificationStrings(locale);
  const { unread } = useNotificationState();
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    void refreshUnread();
    const refresh = () => document.visibilityState === "visible" && void refreshUnread();
    const timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      resetNotifications();
    };
  }, []);

  useLiveEvent("notification", async (data) => {
    await refreshUnread();
    if (isOpen || document.visibilityState !== "visible" || QUIET.test(window.location.pathname)) return;
    const page = await loadPage({ unread: true }).catch(() => null);
    const item = page?.items.find(({ id }) => id === data.id);
    // Thanh toán, quà Pro đã có thông báo nổi riêng (features/realtime).
    if (!item || item.category === "account") return;
    const href = safeHref(item.href);
    toast(item.title, { id: `notification-${item.id}`, description: item.body ?? undefined, action: href ? { label: t.view, onClick: () => window.location.assign(href) } : undefined });
  });

  const count = badge(unread);
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative text-muted-foreground" aria-label={t.open(count)}>
          <Bell />
          {count && (
            <span aria-hidden="true" className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] leading-none font-semibold text-primary-foreground tabular-nums">
              {count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={8} aria-label={t.title} className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-96 max-w-[calc(100vw-1rem)] flex-col p-0">
        <Panel locale={locale} isReadOnly={isReadOnly} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function Panel({ locale, isReadOnly, onClose }: { locale: Locale; isReadOnly: boolean; onClose: () => void }) {
  const t = notificationStrings(locale);
  const { unread, version } = useNotificationState();
  const [items, setItems] = useState<Notification[] | null>(null);
  const [hasFailed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    loadPage().then(
      (page) => !isCancelled && (setItems(page.items), setFailed(false)),
      () => !isCancelled && setFailed(true),
    );
    return () => {
      isCancelled = true;
    };
  }, [version, attempt]);

  const newest = items?.[0]?.id;
  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border pr-1.5 pl-4">
        <p className="font-semibold">{t.title}</p>
        {unread > 0 && newest !== undefined && !isReadOnly && (
          <Button variant="ghost" size="sm" onClick={() => void markAllRead(newest).catch(() => toast.error(t.saveFailed))}>
            {t.readAll}
          </Button>
        )}
      </div>
      <div className="min-h-24 flex-1 overflow-y-auto p-1.5">
        {items?.map((item) => <NotificationRow key={item.id} item={item} locale={locale} onOpen={onClose} />)}
        {items?.length === 0 && <p className="px-3 py-8 text-center text-ui text-muted-foreground">{t.empty}</p>}
        {!items && !hasFailed && [0, 1, 2].map((row) => <Skeleton key={row} className="m-1.5 h-14" />)}
        {!items && hasFailed && (
          <div role="alert" className="flex flex-col items-center gap-3 px-3 py-6 text-ui text-muted-foreground">
            {t.loadFailed}
            <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
              {t.retry}
            </Button>
          </div>
        )}
      </div>
      <Link href={localePath(locale, "/me/notifications/")} prefetch={false} onClick={onClose} className="flex h-11 shrink-0 items-center justify-center rounded-b-xl border-t border-border text-ui font-medium text-primary outline-none hover:bg-item-hover focus-visible:ring-2 focus-visible:ring-ring">
        {t.seeAll}
      </Link>
    </>
  );
}
