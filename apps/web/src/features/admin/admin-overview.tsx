"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuditEntry } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useAdminSummary } from "./admin-summary";
import { ChallengeBlock } from "./challenge-block";
import { FunnelBlock } from "./funnel-block";
import { areaStrings } from "./area-strings";
import { LoadError } from "./list-states";
import { formatVnd } from "./pro-format";
import { has, type Actor } from "./rbac";
import { ADMIN_TABS, pageHref, type AdminSummary, type AdminTabKey, type BadgeKey } from "./sections";
import { useResource } from "./use-resource";

// Tổng quan: việc đang chờ (thẻ dẫn thẳng tới mục với bộ lọc mở sẵn), vài con số chính, thao tác quản trị gần đây.
// Mỗi khối chỉ hiện khi người xem có quyền của nó; số liệu từ GET /api/admin/summary (null = không có quyền).

const ACTIONS = ADMIN_TABS.flatMap((tab) => ("badge" in tab ? [{ key: tab.key as AdminTabKey, badge: tab.badge as BadgeKey, filter: tab.filter as Record<string, string> }] : []));
// Việc gấp trước: tiền của người đọc, rồi người đang chờ mở Pro, rồi kiểm duyệt.
const ACTION_ORDER: BadgeKey[] = ["paymentsClaimed", "proRequestsPending", "commentsReported", "alertsOpen", "contributionsPending"];

export function AdminOverview({ locale, actor }: { locale: Locale; actor: Actor }) {
  const { summary, error, isLoading, canRead, reload } = useAdminSummary();
  return (
    <div className="flex flex-col gap-10">
      {canRead && (
        <>
          {error && !summary && <LoadError locale={locale} message={error} onRetry={reload} />}
          <TodoBlock locale={locale} summary={summary} isLoading={isLoading && !summary} />
          {(has(actor, "users.read") || has(actor, "members.approve")) && <NumbersBlock locale={locale} summary={summary} isLoading={isLoading && !summary} />}
          {has(actor, "users.read") && <FunnelBlock locale={locale} />}
          {has(actor, "users.read") && <ChallengeBlock locale={locale} />}
          {has(actor, "users.read") && <ReferralsBlock locale={locale} />}
        </>
      )}
      {has(actor, "audit.read") && <RecentAudit locale={locale} />}
    </div>
  );
}

function SectionTitle({ children, link }: { children: string; link?: { href: string; label: string } }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-subhead text-foreground">{children}</h2>
      {link && (
        <Link href={link.href} className="inline-flex min-h-6 items-center gap-1 text-ui font-semibold text-primary hover:underline">
          {link.label}
          <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}

function TodoBlock({ locale, summary, isLoading }: { locale: Locale; summary?: AdminSummary; isLoading: boolean }) {
  const text = areaStrings(locale);
  // Chỉ những loại việc người này được xem (khác null).
  const visible = ACTION_ORDER.map((badge) => ACTIONS.find((action) => action.badge === badge)!).filter((action) => summary?.[action.badge] != null);
  const pending = visible.filter((action) => (summary?.[action.badge] ?? 0) > 0);

  return (
    <section>
      <SectionTitle>{text.overview.todo}</SectionTitle>
      {isLoading ? (
        <div className="grid gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex flex-col gap-3 bg-card p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      ) : pending.length === 0 ? (
        summary && (
          <div className="flex items-start gap-3 border border-border bg-card p-5">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-signal-ok" />
            <div>
              <p className="text-item text-foreground">{text.overview.allClear}</p>
              <p className="mt-1 text-desc text-muted-foreground">{text.overview.allClearHint}</p>
            </div>
          </div>
        )
      ) : (
        <ul className="grid pt-px pl-px sm:grid-cols-2 xl:grid-cols-3">
          {pending.map((action) => {
            const count = summary?.[action.badge] ?? 0;
            return (
              <li key={action.key} className="-mt-px -ml-px border border-border bg-card">
                <Link href={pageHref(locale, action.key, action.filter)} className="group flex h-full flex-col gap-2 p-5 transition-colors hover:bg-item-hover">
                  <span className="text-label text-muted-foreground">{text.pages[action.key].label}</span>
                  <span className="text-subhead font-bold text-foreground tabular-nums">{text.overview.actions[action.badge](count)}</span>
                  <span className="mt-auto inline-flex items-center gap-1 pt-1 text-ui font-semibold text-primary">
                    {text.overview.open}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function NumbersBlock({ locale, summary, isLoading }: { locale: Locale; summary?: AdminSummary; isLoading: boolean }) {
  const text = areaStrings(locale).overview;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const cells: { key: string; value: string; label: string; hint?: string }[] = [];
  if (summary?.usersTotal != null) cells.push({ key: "users", value: number.format(summary.usersTotal), label: text.usersTotal, hint: text.usersNew7d(summary.usersNew7d ?? 0) });
  if (summary?.proActive != null) cells.push({ key: "pro", value: number.format(summary.proActive), label: text.proActive });
  if (summary?.revenueMonthVnd != null) cells.push({ key: "revenue", value: formatVnd(summary.revenueMonthVnd), label: text.revenue, hint: text.revenueHint });
  if (!isLoading && cells.length === 0) return null;

  return (
    <section>
      <SectionTitle>{text.numbers}</SectionTitle>
      <dl className="grid gap-px border border-border bg-border sm:grid-cols-3">
        {isLoading
          ? [0, 1, 2].map((index) => (
              <div key={index} className="flex flex-col gap-2 bg-card p-5">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-3 w-20" />
              </div>
            ))
          : cells.map((cell) => (
              <div key={cell.key} className="flex flex-col bg-card p-5">
                <dt className="order-2 mt-1 text-caption text-muted-foreground">{cell.label}</dt>
                <dd className="order-1 text-stat text-foreground tabular-nums">{cell.value}</dd>
                {cell.hint && <dd className="order-3 mt-2 text-meta text-muted-foreground tabular-nums">{cell.hint}</dd>}
              </div>
            ))}
      </dl>
    </section>
  );
}

type ReferralOverview = { rewardedThisMonth: number; referrerDaysThisMonth: number; pending: number; topReferrers: { userId: number; name: string | null; email: string; rewarded: number }[] };

const REFERRAL_TEXT = {
  vi: { title: "Mời bạn bè (tháng này)", rewarded: "Lời mời được thưởng", days: "Ngày Pro cho người mời", pending: "Đang chờ xác nhận email", top: "Mời nhiều nhất", none: "Chưa có lời mời nào được thưởng tháng này." },
  en: { title: "Referrals (this month)", rewarded: "Rewarded invites", days: "Pro days to referrers", pending: "Awaiting email confirmation", top: "Top referrers", none: "No rewarded invites this month yet." },
};

// Chương trình mời bạn bè (GET /api/admin/referrals, quyền users.read): ba con số của tháng và người mời nhiều nhất.
function ReferralsBlock({ locale }: { locale: Locale }) {
  const text = REFERRAL_TEXT[locale];
  const referrals = useResource<ReferralOverview>("/admin/referrals");
  const data = referrals.data;
  if (!data) return referrals.error ? <LoadError locale={locale} message={referrals.error} onRetry={referrals.reload} /> : null;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const cells = [
    { key: "rewarded", value: data.rewardedThisMonth, label: text.rewarded },
    { key: "days", value: data.referrerDaysThisMonth, label: text.days },
    { key: "pending", value: data.pending, label: text.pending },
  ];
  return (
    <section>
      <SectionTitle>{text.title}</SectionTitle>
      <dl className="grid gap-px border border-border bg-border sm:grid-cols-3">
        {cells.map((cell) => (
          <div key={cell.key} className="flex flex-col bg-card p-5">
            <dt className="order-2 mt-1 text-caption text-muted-foreground">{cell.label}</dt>
            <dd className="order-1 text-stat text-foreground tabular-nums">{number.format(cell.value)}</dd>
          </div>
        ))}
      </dl>
      {data.topReferrers.length === 0 ? (
        <p className="mt-3 text-meta text-muted-foreground">{text.none}</p>
      ) : (
        <>
          <h3 className="mt-5 mb-2 text-label text-muted-foreground">{text.top}</h3>
          <ol className="divide-y divide-border border-y border-border">
            {data.topReferrers.map((referrer) => (
              <li key={referrer.userId} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="min-w-0 truncate text-ui text-foreground" title={referrer.email}>
                  {referrer.name || referrer.email}
                  {referrer.name && <span className="ml-2 text-meta text-muted-foreground">{referrer.email}</span>}
                </span>
                <span className="text-ui font-semibold text-foreground tabular-nums">{number.format(referrer.rewarded)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function RecentAudit({ locale }: { locale: Locale }) {
  const text = areaStrings(locale).overview;
  const audit = useResource<{ items: AuditEntry[] }>("/admin/audit?limit=6");
  const entries = audit.data?.items?.slice(0, 6) ?? [];
  const dateFormat = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short" });

  return (
    <section>
      <SectionTitle link={{ href: pageHref(locale, "audit"), label: text.allAudit }}>{text.recent}</SectionTitle>
      {audit.error && !audit.data && <LoadError locale={locale} message={audit.error} onRetry={audit.reload} />}
      {audit.isLoading && !audit.data && (
        <div aria-busy="true" className="divide-y divide-border border-y border-border">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="flex items-center justify-between gap-4 py-3">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))}
        </div>
      )}
      {audit.data && entries.length === 0 && <p className="border border-border bg-card p-6 text-center text-ui text-muted-foreground">{text.recentEmpty}</p>}
      {entries.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {entries.map((entry) => (
            <li key={entry.id} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-6">
              <p className="min-w-0 truncate text-ui text-foreground" title={entry.target ? `${entry.action} ${entry.target}` : entry.action}>
                <span className="font-mono text-meta">{entry.action}</span>
                {entry.target && <span className="ml-2 text-muted-foreground">{entry.target}</span>}
              </p>
              <p className="min-w-0 truncate text-meta text-muted-foreground tabular-nums" title={entry.actorEmail ?? undefined}>
                <span>{entry.actorEmail ?? text.system}</span>
                <span className="ml-4">{dateFormat.format(new Date(entry.at))}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
