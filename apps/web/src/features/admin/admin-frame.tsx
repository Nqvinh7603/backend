"use client";

import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/features/auth/current-user";
import { stripLocale } from "@/features/shell/strip-locale";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { areaStrings } from "./area-strings";
import { TableSkeleton } from "./list-states";
import { has } from "./rbac";
import { badgeCount, navGroupsFor, pageForPath, pageHref, SUMMARY_PERMISSIONS, type AdminPageKey, type AdminSummary } from "./sections";
import { adminStrings } from "./strings";
import { useResource } from "./use-resource";

// Khung khu quản trị (mọi trang dưới /admin): menu mục bên trái từ xl (14rem, dính khi cuộn; bảng các mục được nắn để vừa ~860px còn lại ở 1440px), dưới xl là ô chọn mục
// trên đầu trang. Dưới xl bảng cần hết bề ngang nên menu không đứng cạnh. Số việc đang chờ của từng mục lấy từ một
// GET /api/admin/summary (server nhớ 30 s), tải lại mỗi lần đổi mục; các trang dùng chung qua useAdminSummary().

type SummaryState = { summary?: AdminSummary; error?: string; isLoading: boolean; canRead: boolean; reload: () => void };
const SummaryContext = createContext<SummaryState>({ isLoading: false, canRead: false, reload: () => {} });

export function useAdminSummary() {
  return useContext(SummaryContext);
}

// Số trên nhãn: tối đa "99+" để ô không giãn.
function shortCount(count: number) {
  return count > 99 ? "99+" : String(count);
}

export function AdminFrameSkeleton() {
  return (
    <div aria-busy="true" className="xl:grid xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-8">
      <div className="hidden flex-col gap-2 xl:flex">
        {[40, 0, 56, 48, 52, 0, 64, 60].map((width, index) => (width ? <Skeleton key={index} className="h-4" style={{ width: `${width}%` }} /> : <div key={index} className="h-4" />))}
      </div>
      <div className="min-w-0">
        <Skeleton className="mb-6 h-11 w-full xl:hidden" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 mb-6 h-5 w-full max-w-lg" />
        <TableSkeleton />
      </div>
    </div>
  );
}

export function AdminFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { user, isLoading } = useCurrentUser();
  const current = pageForPath(stripLocale(usePathname()));
  const groups = navGroupsFor(user);
  const canRead = SUMMARY_PERMISSIONS.some((permission) => has(user, permission));
  const summary = useResource<AdminSummary>(canRead ? "/admin/summary" : null);
  const state: SummaryState = { summary: summary.data, error: summary.error, isLoading: summary.isLoading, canRead, reload: summary.reload };

  if (isLoading) return <AdminFrameSkeleton />;
  if (!user || groups.length === 0) {
    const text = adminStrings(locale);
    return (
      <div className="flex max-w-xl items-start gap-3 border border-border bg-card p-5">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="text-ui text-foreground">{user ? text.forbidden : text.signInFirst}</p>
      </div>
    );
  }

  return (
    <SummaryContext value={state}>
      <div className="xl:grid xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-8">
        <AdminNav locale={locale} groups={groups} current={current} summary={summary.data} onNavigate={summary.reload} />
        <div className="min-w-0">
          <SectionSwitcher locale={locale} groups={groups} current={current} summary={summary.data} onNavigate={summary.reload} />
          {children}
        </div>
      </div>
    </SummaryContext>
  );
}

type NavProps = { locale: Locale; groups: ReturnType<typeof navGroupsFor>; current: AdminPageKey; summary?: AdminSummary; onNavigate: () => void };

function AdminNav({ locale, groups, current, summary, onNavigate }: NavProps) {
  const text = areaStrings(locale);
  return (
    <nav aria-label={text.navLabel} className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto pb-6 xl:block">
      {groups.map(({ group, items }, index) => (
        <div key={group} className={cn(index > 0 && "mt-5")}>
          {text.groups[group] && <p className="px-3 pb-1.5 text-label text-muted-foreground">{text.groups[group]}</p>}
          <ul className="flex flex-col gap-0.5">
            {items.map((key) => {
              const count = badgeCount(summary, key);
              const isActive = key === current;
              return (
                <li key={key}>
                  <Link
                    href={pageHref(locale, key)}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn("flex min-h-9 items-center justify-between gap-3 px-3 py-1.5 text-nav text-nav-foreground transition-colors hover:bg-item-hover hover:text-foreground", isActive && "bg-primary-light font-medium text-sidebar-accent-foreground hover:bg-primary-light hover:text-sidebar-accent-foreground")}
                  >
                    <span className="min-w-0 truncate">{text.pages[key].label}</span>
                    {count > 0 && <PendingCount count={count} label={text.pending(count)} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Ô số vuông màu nhấn (không pill): chỉ hiện khi có việc chờ. Trình đọc màn hình nghe "3 việc đang chờ".
function PendingCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center bg-primary px-1.5 text-meta font-semibold text-primary-foreground tabular-nums">
      <span aria-hidden="true">{shortCount(count)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

// Dưới xl: một ô chọn mục cao 44px trên đầu trang, các mục nhóm như menu trái, kèm số việc đang chờ.
function SectionSwitcher({ locale, groups, current, summary, onNavigate }: NavProps) {
  const text = areaStrings(locale);
  const router = useRouter();
  return (
    <div className="mb-6 xl:hidden">
      <Select
        value={current}
        onValueChange={(value) => {
          onNavigate();
          router.push(pageHref(locale, value as AdminPageKey));
        }}
      >
        <SelectTrigger aria-label={text.switcher} className="h-11 w-full text-ui font-medium md:data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-[min(70dvh,32rem)]">
          {groups.map(({ group, items }) => (
            <SelectGroup key={group}>
              {text.groups[group] && <SelectLabel className="text-label">{text.groups[group]}</SelectLabel>}
              {items.map((key) => {
                const count = badgeCount(summary, key);
                return (
                  <SelectItem key={key} value={key} className="min-h-11">
                    <span>{text.pages[key].label}</span>
                    {count > 0 && <PendingCount count={count} label={text.pending(count)} />}
                  </SelectItem>
                );
              })}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
