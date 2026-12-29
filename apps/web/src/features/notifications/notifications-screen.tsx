"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { NotificationRow } from "./notification-row";
import { loadPage, markAllRead, remove, useNotificationState } from "./store";
import { notificationStrings } from "./strings";
import type { Notification, NotificationSetting } from "./types";

type Listing = { items: Notification[]; next?: number | null };

type View = "all" | "unread" | "settings";

// /me/notifications/: mọi thông báo (90 ngày), lọc chưa đọc, xoá từng cái; tab Cài đặt bật tắt từng loại.
export function NotificationsScreen({ locale }: { locale: Locale }) {
  const t = notificationStrings(locale);
  const { realUser, isLoading } = useCurrentUser();
  const [view, setView] = useState<View>("all");
  const isReadOnly = Boolean(realUser?.impersonation);
  return (
    // Cao sẵn gần hết màn: danh sách về thì chân trang không xô.
    <div className="mx-auto min-h-[85dvh] w-full max-w-3xl px-4 py-8 sm:px-8 lg:py-10">
      <h1 className="text-title-sm text-foreground sm:text-title">{t.title}</h1>
      {!realUser && !isLoading ? (
        <p className="mt-4 text-muted-foreground">{t.signIn}</p>
      ) : (
        <>
          <Tabs value={view} onValueChange={(value) => setView(value as View)} className="mt-5">
            <TabsList>
              <TabsTrigger value="all">{t.all}</TabsTrigger>
              <TabsTrigger value="unread">{t.unread}</TabsTrigger>
              <TabsTrigger value="settings">{t.settings}</TabsTrigger>
            </TabsList>
          </Tabs>
          {view === "settings" ? <Settings locale={locale} isReadOnly={isReadOnly} /> : <History key={view} locale={locale} isReady={Boolean(realUser)} isReadOnly={isReadOnly} isUnreadOnly={view === "unread"} />}
        </>
      )}
    </div>
  );
}

function History({ locale, isReady, isReadOnly, isUnreadOnly }: { locale: Locale; isReady: boolean; isReadOnly: boolean; isUnreadOnly: boolean }) {
  const t = notificationStrings(locale);
  const { unread, version } = useNotificationState();
  const [listing, setListing] = useState<Listing | null>(null);
  const [hasFailed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isReady) return;
    let isCancelled = false;
    loadPage({ unread: isUnreadOnly }).then(
      (page) => !isCancelled && (setListing(page), setFailed(false)),
      () => !isCancelled && setFailed(true),
    );
    return () => {
      isCancelled = true;
    };
  }, [isReady, isUnreadOnly, version, attempt]);

  async function more() {
    if (!listing?.next) return;
    try {
      const page = await loadPage({ before: listing.next, unread: isUnreadOnly });
      setListing((current) => current && { items: [...current.items, ...page.items.filter(({ id }) => !current.items.some((item) => item.id === id))], next: page.next });
    } catch {
      toast.error(t.loadFailed);
    }
  }

  async function drop(id: number) {
    try {
      await remove(id);
      setListing((current) => current && { ...current, items: current.items.filter((item) => item.id !== id) });
    } catch {
      toast.error(t.saveFailed);
    }
  }

  const read = (id: number) => setListing((current) => current && { ...current, items: current.items.map((item) => (item.id === id ? { ...item, read: true } : item)) });
  const newest = listing?.items[0]?.id;
  return (
    <section className="mt-2">
      {/* Chỗ của nút luôn giữ. */}
      <div className="flex h-10 items-center justify-end">
        {unread > 0 && newest !== undefined && !isReadOnly && (
          <Button variant="ghost" size="sm" onClick={() => void markAllRead(newest).catch(() => toast.error(t.saveFailed))}>
            {t.readAll}
          </Button>
        )}
      </div>
      <div className="mt-1">
        {!listing && !hasFailed && [0, 1, 2, 3].map((row) => <Skeleton key={row} className="mb-2 h-14" />)}
        {!listing && hasFailed && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-ui text-muted-foreground">
            {t.loadFailed}
            <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
              {t.retry}
            </Button>
          </div>
        )}
        {listing?.items.length === 0 && <p className="py-10 text-center text-muted-foreground">{isUnreadOnly ? t.emptyUnread : t.empty}</p>}
        {listing && listing.items.length > 0 && (
          <ul className="divide-y divide-border border-y border-border">
            {listing.items.map((item) => (
              <li key={item.id} className="flex items-start gap-1 py-1">
                <NotificationRow item={item} locale={locale} onOpen={({ id }) => read(id)} className="flex-1" />
                {!isReadOnly && (
                  <Button variant="ghost" size="icon" className="mt-1.5 shrink-0 text-muted-foreground" aria-label={`${t.remove}: ${item.title}`} onClick={() => void drop(item.id)}>
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {listing?.next && (
          <Button variant="outline" className="mt-4" onClick={() => void more()}>
            {t.more}
          </Button>
        )}
      </div>
    </section>
  );
}

function Settings({ locale, isReadOnly }: { locale: Locale; isReadOnly: boolean }) {
  const t = notificationStrings(locale);
  const { realUser } = useCurrentUser();
  const [settings, setSettings] = useState<NotificationSetting[] | null>(null);
  const [hasFailed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    api<NotificationSetting[]>("/me/notifications/settings").then(
      (value) => !isCancelled && (setSettings(value), setFailed(false)),
      () => !isCancelled && setFailed(true),
    );
    return () => {
      isCancelled = true;
    };
  }, [attempt]);

  const put = (category: string, on: boolean) => setSettings((current) => current && current.map((item) => (item.category === category ? { ...item, on } : item)));
  async function change(category: string, on: boolean) {
    put(category, on);
    try {
      await api(`/me/notifications/settings/${category}`, { method: "PUT", body: { on } });
    } catch {
      put(category, !on);
      toast.error(t.saveFailed);
    }
  }

  // Việc quản trị chỉ tới chủ site.
  const shown = settings?.filter(({ category }) => category !== "staff" || realUser?.role === "OWNER");
  return (
    <section className="mt-5">
      <p className="text-ui text-muted-foreground">{t.settingsHint}</p>
      <div className="mt-3 divide-y divide-border border-y border-border">
        {!shown && !hasFailed && [0, 1, 2].map((row) => <Skeleton key={row} className="my-2 h-12" />)}
        {!shown && hasFailed && (
          <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-ui text-muted-foreground">
            {t.loadFailed}
            <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
              {t.retry}
            </Button>
          </div>
        )}
        {shown?.map(({ category, on }) => (
          <label key={category} className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-3">
            <span className="min-w-0">
              <span className="block text-ui font-medium">{t.categories[category].label}</span>
              <span className="block text-sm text-muted-foreground">{t.categories[category].hint}</span>
            </span>
            <Switch checked={on} disabled={isReadOnly} aria-label={t.categories[category].label} onCheckedChange={(value) => void change(category, value)} />
          </label>
        ))}
      </div>
    </section>
  );
}
