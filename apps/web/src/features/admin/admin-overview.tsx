"use client";

import { InlinePresenceDot } from "@/features/presence/presence-dot";
import { presenceStrings } from "@/features/presence/presence-format";
import { Activity, Bug, CheckCircle2, ChevronRight, Crown, FileQuestion, MessageSquareWarning, ReceiptText, ShieldAlert, UserCheck, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { Skeleton } from "@/components/ui/skeleton";
import type { Contribution, CursorPage, InboxPage, Page } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { vnDay, type ActivityPage } from "./activity-format";
import type { AiSpend } from "./ai-spend-panel";
import { useAdminSummary } from "./admin-summary";
import { areaStrings } from "./area-strings";
import type { QueueItem } from "./comment-bans";
import type { FunnelReport, FunnelStep } from "./funnel";
import { LoadError } from "./list-states";
import { formatVnd } from "./pro-format";
import { has, type Actor } from "./rbac";
import { ALL_BADGES, pageHref, type AdminPageKey, type AdminSummary, type BadgeKey } from "./sections";
import { useResource } from "./use-resource";

// Tổng quan (06/12/2026, phương án A): việc cần làm (mỗi dòng: icon, việc gì, ngữ cảnh, một nút dẫn thẳng tới đúng dòng
// trong bảng), bốn số chính, rồi hai cột: phễu 7 ngày và hoạt động hôm nay (năm người đầu, "Xem tất cả" mở bảng đầy đủ
// /admin/activity/). Phễu đầy đủ, nguồn, thử thách, mời bạn bè ở /admin/sources/. Mỗi khối chỉ hiện khi người xem có quyền
// của nó; số liệu từ GET /api/admin/summary (null = không có quyền), /api/admin/activity và /api/admin/funnel.

const TODO_ICONS: Record<BadgeKey, LucideIcon> = { paymentsClaimed: ReceiptText, proRequestsPending: UserCheck, commentsReported: MessageSquareWarning, contributionsPending: FileQuestion, bugReportsNew: Bug, alertsOpen: ShieldAlert };
// Nút của mỗi việc mở đúng bảng, lọc sẵn đúng loại (dòng cần xử lý đã ghim đầu bảng).
const TODO_LINKS: Record<BadgeKey, { key: AdminPageKey; query?: Record<string, string> }> = {
  paymentsClaimed: { key: "orders", query: { kind: "order", status: "action" } },
  proRequestsPending: { key: "orders", query: { kind: "request", status: "action" } },
  commentsReported: { key: "moderation", query: { type: "comment", status: "action" } },
  contributionsPending: { key: "moderation", query: { type: "contribution", status: "action" } },
  bugReportsNew: { key: "feedback", query: { status: "NEW" } },
  alertsOpen: { key: "alerts", query: { status: "OPEN" } },
};
// Bước phễu hiện ở Tổng quan (bản đầy đủ tám bước ở Nguồn & phễu).
const OVERVIEW_STEPS: FunnelStep[] = ["signup", "onboarding_step", "pro_trial_used", "checkout_opened", "order_confirmed"];
const STEP_TEXT: Record<Locale, Partial<Record<FunnelStep, string>>> = {
  vi: { signup: "Đăng ký", onboarding_step: "Làm bước đầu", pro_trial_used: "Dùng thử Pro", checkout_opened: "Mở thanh toán", order_confirmed: "Trả tiền" },
  en: { signup: "Signed up", onboarding_step: "First step", pro_trial_used: "Pro trial", checkout_opened: "Checkout", order_confirmed: "Paid" },
};

export function AdminOverview({ locale, actor }: { locale: Locale; actor: Actor }) {
  const { summary, error, isLoading, canRead, reload } = useAdminSummary();
  const canPeople = has(actor, "users.read");
  // Hoạt động hôm nay: số tổng của ngày và năm người hoạt động nhiều nhất (cùng một request).
  const today = useResource<ActivityPage>(canPeople ? `/admin/activity?day=${vnDay()}&size=5` : null);
  return (
    <div className="flex flex-col gap-8">
      {canRead && (
        <>
          {error && !summary && <LoadError locale={locale} message={error} onRetry={reload} />}
          <TodoBlock locale={locale} summary={summary} isLoading={isLoading && !summary} />
          <KpiBlock locale={locale} summary={summary} today={today.data} isLoading={isLoading && !summary} />
        </>
      )}
      {canPeople && (
        <div className="grid gap-4 lg:grid-cols-2">
          <FunnelCard locale={locale} />
          <TodayCard locale={locale} page={today.data} error={today.error} onRetry={today.reload} />
        </div>
      )}
      {has(actor, "analytics.read") && <AiSpendCard locale={locale} />}
      {has(actor, "analytics.read") && <DuelCard locale={locale} />}
    </div>
  );
}

function TodoBlock({ locale, summary, isLoading }: { locale: Locale; summary?: AdminSummary; isLoading: boolean }) {
  const text = areaStrings(locale).overview;
  const pending = ALL_BADGES.filter((badge) => (summary?.[badge] ?? 0) > 0);
  return (
    <section aria-labelledby="todo-title">
      <h2 id="todo-title" className="text-subhead text-foreground">
        {text.todo}
      </h2>
      <div className="mt-3 border border-border bg-card">
        {isLoading ? (
          [0, 1].map((index) => (
            <div key={index} className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0">
              <Skeleton className="size-8 shrink-0" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ))
        ) : pending.length === 0 ? (
          summary && (
            <div className="flex items-start gap-3 px-4 py-4">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-signal-ok" />
              <div>
                <p className="text-item text-foreground">{text.allClear}</p>
                <p className="mt-0.5 text-meta text-muted-foreground">{text.allClearHint}</p>
              </div>
            </div>
          )
        ) : (
          <ul>
            {pending.map((badge) => (
              <TodoRow key={badge} locale={locale} badge={badge} count={summary?.[badge] ?? 0} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// Ngữ cảnh của một việc: dòng đầu tiên đang chờ của loại đó (mã đơn và số tiền, email người xin Pro, bài có bình luận…).
function todoContextPath(badge: BadgeKey): string | null {
  switch (badge) {
    case "paymentsClaimed":
      return "/admin/pro/inbox?kind=ORDER&status=PAID_CLAIMED&size=1";
    case "proRequestsPending":
      return "/admin/pro/inbox?kind=REQUEST&status=PENDING&size=1";
    case "commentsReported":
      return "/admin/comments?filter=REPORTED";
    case "contributionsPending":
      return "/admin/contributions?status=PENDING&page=0";
    case "alertsOpen":
      return null;
    default:
      return null;
  }
}

function TodoRow({ locale, badge, count }: { locale: Locale; badge: BadgeKey; count: number }) {
  const text = areaStrings(locale).overview;
  const context = useResource<InboxPage | CursorPage<QueueItem> | Page<Contribution>>(todoContextPath(badge));
  const Icon = TODO_ICONS[badge];
  const link = TODO_LINKS[badge];
  const first = context.data?.items[0] as InboxPage["items"][number] | QueueItem | Contribution | undefined;
  let detail: string | undefined;
  if (badge === "alertsOpen") detail = text.todoContext.alert;
  else if (first && "kind" in first && first.kind === "ORDER") detail = text.todoContext.order(first.order.code, formatVnd(first.order.amountVnd));
  else if (first && "kind" in first && first.kind === "REQUEST") detail = text.todoContext.request(first.request.user.email);
  else if (first && "target" in first) detail = text.todoContext.comment(first.target);
  else if (first && "title" in first) detail = text.todoContext.contribution(first.title);
  return (
    <li className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0">
      <span className="grid size-8 shrink-0 place-items-center bg-warning-bg text-warning" aria-hidden>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-item text-foreground">{text.todos[badge].what(count)}</p>
        {detail ? <p className="truncate text-meta text-muted-foreground">{detail}</p> : context.isLoading && <Skeleton className="mt-1 h-3 w-40" />}
      </div>
      <Link href={pageHref(locale, link.key, link.query)} className="inline-flex h-8 shrink-0 items-center border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
        {text.todos[badge].action}
      </Link>
    </li>
  );
}

function KpiBlock({ locale, summary, today, isLoading }: { locale: Locale; summary?: AdminSummary; today?: ActivityPage; isLoading: boolean }) {
  const text = areaStrings(locale).overview.kpis;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const kpis = today?.kpis;
  const cards: { key: string; icon: LucideIcon; label: string; value: string; hint?: string; online?: string }[] = [];
  // Ô Người dùng thêm một dòng nhỏ "● Đang online: N" (nhịp trong 2 phút, kể cả quản trị viên).
  const online = summary?.usersOnline != null ? presenceStrings(locale).onlineCount(number.format(summary.usersOnline)) : undefined;
  if (summary?.usersTotal != null) cards.push({ key: "users", icon: Users, label: text.users, value: number.format(summary.usersTotal), hint: kpis ? text.usersHint(kpis.signups) : undefined, online });
  if (kpis) cards.push({ key: "active", icon: Activity, label: text.active, value: number.format(kpis.activeMembers), hint: text.activeHint(kpis.questions) });
  if (summary?.proActive != null) cards.push({ key: "pro", icon: Crown, label: text.pro, value: number.format(summary.proActive) });
  if (summary?.revenueMonthVnd != null) cards.push({ key: "revenue", icon: Wallet, label: text.revenue, value: formatVnd(summary.revenueMonthVnd), hint: kpis ? text.revenueHint(kpis.ordersPaid) : undefined });
  if (!isLoading && cards.length === 0) return null;
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {isLoading
        ? [0, 1, 2, 3].map((index) => (
            <div key={index} className="flex flex-col gap-2 border border-border bg-card p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))
        : cards.map((card) => (
            <div key={card.key} className="flex flex-col border border-border bg-card p-4">
              <dt className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
                {card.label}
                <span className="grid size-8 place-items-center bg-muted text-foreground" aria-hidden>
                  <card.icon className="size-4" />
                </span>
              </dt>
              <dd className="mt-2 text-stat text-foreground tabular-nums">{card.value}</dd>
              {card.hint && <dd className="text-meta text-muted-foreground tabular-nums">{card.hint}</dd>}
              {card.online && (
                <dd className="mt-1 inline-flex items-center gap-1.5 text-meta text-muted-foreground tabular-nums">
                  <InlinePresenceDot />
                  {card.online}
                </dd>
              )}
            </div>
          ))}
    </dl>
  );
}

function CardTitle({ id, title, link }: { id: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-center gap-4">
      <h2 id={id} className="flex-1 text-subhead text-foreground">
        {title}
      </h2>
      {link && (
        <Link href={link.href} className="inline-flex min-h-6 items-center gap-0.5 text-ui font-semibold text-primary hover:underline">
          {link.label}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

// Chi phí AI chấm tháng này (một dòng), dẫn sang /admin/ai-interview/. Ẩn khi chưa có lượt gọi nào.
function AiSpendCard({ locale }: { locale: Locale }) {
  const spend = useResource<AiSpend>("/admin/ai-interview/spend");
  if (!spend.data || spend.data.calls === 0) return null;
  const { costUsd, capUsd, paused } = spend.data;
  const label = areaStrings(locale).pages.aiSpend.label;
  return (
    <section aria-labelledby="ai-spend-title" className="border border-border bg-card p-4">
      <CardTitle id="ai-spend-title" title={label} link={{ href: pageHref(locale, "aiSpend"), label: areaStrings(locale).overview.funnelMore }} />
      <p className="mt-2 text-ui tabular-nums text-foreground">
        ${costUsd.toFixed(2)} / ${capUsd.toFixed(0)}
        {paused ? (locale === "vi" ? " · đang tạm dừng" : " · paused") : ""}
      </p>
    </section>
  );
}

type DuelStats = { today: number; completedToday: number; forfeitToday: number; week: number };

// Đấu nhanh 1v1: số trận xong hôm nay, tỉ lệ đấu hết 5 câu (còn lại là bỏ cuộc), tổng 7 ngày. Ẩn khi 7 ngày chưa có trận nào.
function DuelCard({ locale }: { locale: Locale }) {
  const stats = useResource<DuelStats>("/admin/duels/stats");
  if (!stats.data || stats.data.week === 0) return null;
  const { today, completedToday, week } = stats.data;
  const rate = today === 0 ? null : Math.round((100 * completedToday) / today);
  const vi = locale === "vi";
  return (
    <section aria-labelledby="duel-stats-title" className="border border-border bg-card p-4">
      <CardTitle id="duel-stats-title" title={vi ? "Đấu nhanh 1v1" : "Quiz duels"} />
      <p className="mt-2 text-ui tabular-nums text-foreground">
        {vi ? `Hôm nay ${today} trận` : `${today} today`}
        {rate !== null ? (vi ? ` · ${rate}% đấu hết` : ` · ${rate}% completed`) : ""}
        {vi ? ` · 7 ngày ${week}` : ` · ${week} in 7 days`}
      </p>
    </section>
  );
}

// Phễu 7 ngày: mỗi bước một thanh, dài theo bước đầu (Đăng ký = 100%).
function FunnelCard({ locale }: { locale: Locale }) {
  const text = areaStrings(locale).overview;
  const funnel = useResource<FunnelReport>("/admin/funnel");
  const number = new Intl.NumberFormat(intlLocale(locale));
  const counts = OVERVIEW_STEPS.map((step) => ({ step, value: funnel.data?.steps.find((row) => row.event === step)?.last7 ?? 0 }));
  const max = Math.max(1, ...counts.map((count) => count.value));
  return (
    <section aria-labelledby="funnel7-title" className="border border-border bg-card p-4">
      <CardTitle id="funnel7-title" title={text.funnel} link={{ href: pageHref(locale, "sources"), label: text.funnelMore }} />
      {funnel.error && !funnel.data && <LoadError locale={locale} message={funnel.error} onRetry={funnel.reload} className="mt-3" />}
      {!funnel.data && !funnel.error ? (
        <div aria-busy="true" className="mt-3 flex flex-col gap-4">
          {OVERVIEW_STEPS.map((step) => (
            <Skeleton key={step} className="h-4 w-full" />
          ))}
        </div>
      ) : (
        funnel.data && (
          <ol className="mt-1">
            {counts.map(({ step, value }) => (
              <li key={step} className="mt-3 flex items-center gap-3 text-ui">
                <span className="w-32 shrink-0 truncate text-foreground">{STEP_TEXT[locale][step]}</span>
                <span className="h-2 flex-1 bg-muted" aria-hidden>
                  <span className="block h-full bg-primary" style={{ width: `${Math.round((value / max) * 100)}%` }} />
                </span>
                <span className="w-10 text-right text-foreground tabular-nums">{number.format(value)}</span>
              </li>
            ))}
          </ol>
        )
      )}
    </section>
  );
}

// Hoạt động hôm nay: năm người hoạt động nhiều nhất, số câu đã học và giờ gần nhất (giờ Việt Nam).
function TodayCard({ locale, page, error, onRetry }: { locale: Locale; page?: ActivityPage; error?: string; onRetry: () => void }) {
  const text = areaStrings(locale).overview;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const rows = page?.items.slice(0, 5) ?? [];
  return (
    <section aria-labelledby="today-title" className="border border-border bg-card p-4">
      <CardTitle id="today-title" title={text.today} link={{ href: pageHref(locale, "activity"), label: text.seeAll }} />
      {error && !page && <LoadError locale={locale} message={error} onRetry={onRetry} className="mt-3" />}
      {!page && !error && (
        <div aria-busy="true" className="mt-3 flex flex-col gap-4">
          {[0, 1, 2, 3, 4].map((index) => (
            <Skeleton key={index} className="h-5 w-full" />
          ))}
        </div>
      )}
      {page && rows.length === 0 && <p className="mt-3 text-ui text-muted-foreground">{text.todayEmpty}</p>}
      {rows.length > 0 && (
        <ol className="mt-1">
          {rows.map((row) => {
            const name = row.name || row.email;
            return (
              <li key={row.id} className="mt-3 flex items-center gap-3 text-ui">
                <Avatar className="size-7">
                  {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                  <MemberFallback id={row.id} name={row.name} email={row.email} className="text-meta" />
                </Avatar>
                <span className="min-w-0 flex-1 truncate text-foreground" title={row.email}>
                  {name}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{text.questions(row.questions)}</span>
                <span className="w-12 shrink-0 text-right text-meta text-muted-foreground tabular-nums">{row.lastAt ? time.format(new Date(row.lastAt)) : "—"}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
