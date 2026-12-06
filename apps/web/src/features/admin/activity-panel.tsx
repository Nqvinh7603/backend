"use client";

import { ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { joinedOn, readDay, shiftDay, timeRange, vnDay, type ActivityKpis, type ActivityPage, type ActivityRow } from "./activity-format";
import { EmptyRow, SkeletonRows } from "./data-table";
import { LoadError } from "./list-states";
import { formatDay } from "./people-format";
import { canViewPersonDetail, type Actor } from "./rbac";
import { pageHref } from "./sections";
import { errorMessage } from "./use-resource";

const COLUMNS = 10;
const PAGE_SIZE = 50;

const TEXT = {
  vi: {
    prev: "Ngày trước",
    next: "Ngày sau",
    today: "Hôm nay",
    pickDay: "Chọn ngày",
    kpis: {
      active: "Thành viên hoạt động",
      signups: "Đăng ký mới",
      questions: "Câu hỏi đã học",
      posts: "Bài đã đọc",
      code: "Chạy / nộp code",
      mocks: "Câu phỏng vấn thử",
      checkouts: "Mở trang thanh toán",
      orders: "Đơn tạo / đã trả",
    },
    columns: { member: "Thành viên", joined: "Tham gia", plan: "Gói", questions: "Câu hỏi", posts: "Bài đọc", code: "Code chạy / nộp", mocks: "Phỏng vấn", challenge: "Thử thách", checkout: "Thanh toán mở / đơn", time: "Giờ (VN)" },
    pro: "Pro",
    free: "Miễn phí",
    isNew: "Mới",
    detail: (name: string) => `Xem chi tiết ${name}`,
    empty: "Chưa có thành viên nào hoạt động trong ngày này.",
    more: "Tải thêm",
    note: "Câu hỏi, bài đọc và phỏng vấn thử lấy từ tiến độ đã đồng bộ (chỉ thành viên đăng nhập, theo ngày trên máy người học). Bài đọc = bài đánh dấu đã học. Code giữ 30 ngày. Không tính chủ site và quản trị viên. Dòng toàn số 0 là người chỉ đăng nhập hoặc xem trang.",
  },
  en: {
    prev: "Previous day",
    next: "Next day",
    today: "Today",
    pickDay: "Pick a day",
    kpis: {
      active: "Active members",
      signups: "New sign-ups",
      questions: "Questions learned",
      posts: "Posts read",
      code: "Code runs / submits",
      mocks: "Mock interview answers",
      checkouts: "Checkouts opened",
      orders: "Orders created / paid",
    },
    columns: { member: "Member", joined: "Joined", plan: "Plan", questions: "Questions", posts: "Posts", code: "Code runs / submits", mocks: "Mock", challenge: "Challenge", checkout: "Checkout opened / orders", time: "Time (VN)" },
    pro: "Pro",
    free: "Free",
    isNew: "New",
    detail: (name: string) => `Open details of ${name}`,
    empty: "No member was active on this day.",
    more: "Load more",
    note: "Questions, posts and mock interviews come from synced progress (signed-in members only, by the learner's own calendar day). Posts = posts marked as learned. Code runs are kept 30 days. The owner and admins are left out. A row of zeros is someone who only signed in or browsed.",
  },
} satisfies Record<Locale, unknown>;

type State = { key: string; kpis: ActivityKpis | null; rows: ActivityRow[]; next: string | null; error?: string };

// Tab Hoạt động (06/12/2026, chủ dự án: "muốn biết thành viên làm gì mỗi ngày"): một ngày giờ Việt Nam, mặc định hôm nay,
// ?day=YYYY-MM-DD để gửi link. Hàng số tổng của ngày, rồi mỗi thành viên hoạt động một dòng, nhiều hoạt động nhất lên đầu,
// 50 dòng mỗi lần ("Tải thêm" theo con trỏ). Quyền như tab Người dùng (users.read); chi tiết người dùng chỉ OWNER mở được.
export function ActivityPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = TEXT[locale];
  const [params, setParams] = useUrlParams();
  const today = vnDay();
  const day = readDay(params.get("day"), today);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<State | null>(null);
  const [isMoreLoading, setMoreLoading] = useState(false);
  const key = `${day}:${version}`;
  const latest = useRef(key);

  useEffect(() => {
    const requestKey = `${day}:${version}`;
    latest.current = requestKey;
    api<ActivityPage>(`/admin/activity?day=${day}&size=${PAGE_SIZE}`).then(
      (page) => latest.current === requestKey && setState({ key: requestKey, kpis: page.kpis ?? null, rows: page.items, next: page.next ?? null }),
      (cause: unknown) => latest.current === requestKey && setState({ key: requestKey, kpis: null, rows: [], next: null, error: errorMessage(cause) }),
    );
  }, [day, version]);

  async function more() {
    if (!state?.next) return;
    setMoreLoading(true);
    try {
      const page = await api<ActivityPage>(`/admin/activity?day=${day}&size=${PAGE_SIZE}&cursor=${encodeURIComponent(state.next)}`);
      setState((previous) => (previous && previous.key === key ? { ...previous, rows: [...previous.rows, ...page.items], next: page.next ?? null } : previous));
    } catch (cause) {
      setState((previous) => (previous ? { ...previous, error: errorMessage(cause) } : previous));
    } finally {
      setMoreLoading(false);
    }
  }

  const goTo = (value: string) => setParams({ day: value === today ? null : value }, "push");
  const current = state?.key === key ? state : null;
  const isLoading = !current;
  const canDetail = canViewPersonDetail(actor);
  const number = new Intl.NumberFormat(intlLocale(locale));
  const dayLabel = new Intl.DateTimeFormat(intlLocale(locale), { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label={t.prev} title={t.prev} onClick={() => goTo(shiftDay(day, -1))}>
          <ChevronLeft aria-hidden />
        </Button>
        <Input type="date" aria-label={t.pickDay} value={day} max={today} onChange={(event) => event.target.value && goTo(readDay(event.target.value, today))} className="h-9 w-40 md:h-9" />
        <Button variant="outline" size="icon-sm" aria-label={t.next} title={t.next} disabled={day >= today} onClick={() => goTo(shiftDay(day, 1))}>
          <ChevronRight aria-hidden />
        </Button>
        {day !== today && (
          <Button variant="ghost" size="sm" onClick={() => goTo(today)}>
            {t.today}
          </Button>
        )}
        <span className="text-ui text-muted-foreground first-letter:uppercase">{dayLabel}</span>
      </div>

      {current?.error && <LoadError locale={locale} message={current.error} onRetry={() => setVersion((value) => value + 1)} />}

      <Kpis locale={locale} kpis={current?.kpis ?? null} isLoading={isLoading} />

      <div className="border border-border bg-card">
        <Table className="min-w-[64rem]" containerProps={{ className: "max-h-[calc(100dvh-17rem)] min-h-64 overflow-auto" }}>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">{t.columns.member}</TableHead>
              <TableHead>{t.columns.joined}</TableHead>
              <TableHead>{t.columns.plan}</TableHead>
              <TableHead className="text-right">{t.columns.questions}</TableHead>
              <TableHead className="text-right">{t.columns.posts}</TableHead>
              <TableHead className="text-right">{t.columns.code}</TableHead>
              <TableHead className="text-right">{t.columns.mocks}</TableHead>
              <TableHead className="text-right">{t.columns.challenge}</TableHead>
              <TableHead className="text-right">{t.columns.checkout}</TableHead>
              <TableHead className="pr-5 text-right">{t.columns.time}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && state && "opacity-60")}>
            {!state && <SkeletonRows columns={COLUMNS} />}
            {current && !current.error && current.rows.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} />}
            {(current ?? state)?.rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-72 pl-5">
                  <Member locale={locale} row={row} day={day} canDetail={canDetail} />
                </TableCell>
                <TableCell className="text-meta text-muted-foreground tabular-nums">{formatDay(locale, row.joinedAt)}</TableCell>
                <TableCell>{row.pro ? <span className="text-ui font-semibold text-primary">{t.pro}</span> : <span className="text-ui text-muted-foreground">{t.free}</span>}</TableCell>
                <Count value={row.questions} format={number} />
                <Count value={row.posts} format={number} />
                <Pair a={row.codeRuns} b={row.codeSubmits} format={number} />
                <Count value={row.mocks} format={number} />
                <Count value={row.challenges} format={number} />
                <Pair a={row.checkouts} b={row.orders} format={number} />
                <TableCell className="pr-5 text-right text-meta text-muted-foreground tabular-nums">{timeRange(row.firstAt, row.lastAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {current?.next && (
        <div>
          <Button variant="outline" disabled={isMoreLoading} aria-busy={isMoreLoading} onClick={more}>
            {isMoreLoading && <LoaderCircle className="animate-spin" />}
            {t.more}
          </Button>
        </div>
      )}
      <p className="max-w-3xl text-meta text-muted-foreground">{t.note}</p>
    </div>
  );
}

function Member({ locale, row, day, canDetail }: { locale: Locale; row: ActivityRow; day: string; canDetail: boolean }) {
  const t = TEXT[locale];
  const name = row.name || row.email;
  const body = (
    <>
      <Avatar className="size-9">
        {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-ui font-medium text-foreground">
          <span className={cn("truncate", canDetail && "group-hover:text-primary group-hover:underline")} title={name}>
            {name}
          </span>
          {joinedOn(row.joinedAt, day) && <span className="shrink-0 border border-primary px-1.5 text-meta font-semibold text-primary">{t.isNew}</span>}
        </span>
        <span className="block truncate text-meta text-muted-foreground" title={row.email}>
          {row.email}
        </span>
      </span>
    </>
  );
  if (!canDetail) return <div className="flex items-center gap-3">{body}</div>;
  return (
    <Link href={pageHref(locale, "people", { user: String(row.id) })} prefetch={false} aria-label={t.detail(name)} className="group flex items-center gap-3">
      {body}
    </Link>
  );
}

function Count({ value, format }: { value: number; format: Intl.NumberFormat }) {
  return <TableCell className={cn("text-right tabular-nums", value > 0 ? "text-ui font-semibold text-foreground" : "text-ui text-muted-foreground")}>{value > 0 ? format.format(value) : "—"}</TableCell>;
}

function Pair({ a, b, format }: { a: number; b: number; format: Intl.NumberFormat }) {
  if (a === 0 && b === 0) return <TableCell className="text-right text-ui text-muted-foreground">—</TableCell>;
  return (
    <TableCell className="text-right text-ui text-foreground tabular-nums">
      <span className={cn(a > 0 && "font-semibold")}>{format.format(a)}</span>
      <span className="text-muted-foreground"> / </span>
      <span className={cn(b > 0 && "font-semibold")}>{format.format(b)}</span>
    </TableCell>
  );
}

// Hàng số của ngày: 2 cột trên điện thoại, 4 cột từ sm, 8 cột trên màn rộng. Hai ô ghép (code, đơn) hiện "a / b".
function Kpis({ locale, kpis, isLoading }: { locale: Locale; kpis: ActivityKpis | null; isLoading: boolean }) {
  const t = TEXT[locale].kpis;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const cells = kpis
    ? [
        { key: "active", label: t.active, value: number.format(kpis.activeMembers) },
        { key: "signups", label: t.signups, value: number.format(kpis.signups) },
        { key: "questions", label: t.questions, value: number.format(kpis.questions) },
        { key: "posts", label: t.posts, value: number.format(kpis.posts) },
        { key: "code", label: t.code, value: `${number.format(kpis.codeRuns)} / ${number.format(kpis.codeSubmits)}` },
        { key: "mocks", label: t.mocks, value: number.format(kpis.mocks) },
        { key: "checkouts", label: t.checkouts, value: number.format(kpis.checkouts) },
        { key: "orders", label: t.orders, value: `${number.format(kpis.ordersCreated)} / ${number.format(kpis.ordersPaid)}` },
      ]
    : [];
  if (!isLoading && cells.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-4 2xl:grid-cols-8">
      {isLoading
        ? Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="flex flex-col gap-2 bg-card p-4">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))
        : cells.map((cell) => (
            <div key={cell.key} className="flex flex-col bg-card p-4">
              <dt className="order-2 mt-1 text-caption text-muted-foreground">{cell.label}</dt>
              <dd className="order-1 text-stat text-foreground tabular-nums">{cell.value}</dd>
            </div>
          ))}
    </dl>
  );
}
