"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { donePercent, hasLearnerFilters, LEARNER_VIAS, LEARNERS_DEFAULTS, learnersPath, readLearnersView, type CourseStats, type LearnerPage, type LearnerVia } from "./courses-admin";
import { EmptyRow, FilterSelect, SkeletonRows, ToolbarSearch, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { formatDate } from "./pro-format";
import { pageHref } from "./sections";
import { usePagedList } from "./use-paged-list";
import { useResource } from "./use-resource";

const strings = {
  vi: {
    course: "Khoá học",
    stats: { joined: "Đã tham gia", week: "7 ngày qua", bought: "Đã mua", max: "Qua Max", trial: "Học thử", started: "Xong từ 1 chương", finished: "Học hết" },
    free: "Miễn phí",
    paid: "Trả phí",
    note: "Học thử: thành viên đã mở chương 1 của khoá trả phí mà chưa mua, không tính vào Đã tham gia. Khách chưa đăng nhập và tài khoản quản trị không được đếm.",
    filter: (title: string) => `Xem người học ${title}`,
    who: "Người học",
    via: "Tham gia bằng",
    vias: { all: "Tất cả", FREE: "Khoá miễn phí", BOUGHT: "Đã mua", MAX: "Pro Max", TRIAL: "Học thử", STAFF: "Quản trị" } satisfies Record<LearnerVia | "all", string>,
    all: "Tất cả",
    search: "Tìm tên hoặc email",
    joinedAt: "Ngày tham gia",
    progress: "Tiến độ",
    chapters: (done: number, total: number) => `${done}/${total} chương`,
    last: "Đọc gần nhất",
    chapter: (n: number) => `Chương ${n}`,
    never: "Chưa mở chương nào",
    count: (n: string) => `${n} lượt tham gia`,
    empty: "Không có ai khớp bộ lọc.",
    emptyAll: "Chưa có ai tham gia khoá nào.",
  },
  en: {
    course: "Course",
    stats: { joined: "Joined", week: "Last 7 days", bought: "Bought", max: "Through Max", trial: "Trying", started: "Finished 1+ chapter", finished: "Finished all" },
    free: "Free",
    paid: "Paid",
    note: "Trying: members who opened chapter 1 of a paid course without buying it, left out of Joined. Guests and staff are not counted.",
    filter: (title: string) => `Show learners of ${title}`,
    who: "Learner",
    via: "Joined by",
    vias: { all: "All", FREE: "Free course", BOUGHT: "Bought", MAX: "Pro Max", TRIAL: "Trying", STAFF: "Staff" } satisfies Record<LearnerVia | "all", string>,
    all: "All",
    search: "Search name or email",
    joinedAt: "Joined",
    progress: "Progress",
    chapters: (done: number, total: number) => `${done}/${total} chapters`,
    last: "Last read",
    chapter: (n: number) => `Chapter ${n}`,
    never: "No chapter opened yet",
    count: (n: string) => `${n} enrolments`,
    empty: "Nobody matches the filters.",
    emptyAll: "Nobody has joined a course yet.",
  },
};

const STAT_KEYS = ["joined", "week", "bought", "max", "trial", "started", "finished"] as const;
const statOf = (row: CourseStats, key: (typeof STAT_KEYS)[number]) => (key === "week" ? row.joined7d : row[key]);

// Quản trị › Khoá học (26/12/2026, chủ dự án: "biết bao nhiêu người tham gia và những ai"): bảng số theo khoá, rồi bảng người học.
export function CoursesPanel({ locale }: { locale: Locale }) {
  const t = strings[locale];
  const [params, setParams] = useUrlParams();
  const view = readLearnersView(params);
  const stats = useResource<CourseStats[]>("/admin/courses/stats");
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const list = usePagedList<LearnerPage>(learnersPath(view), view.paging, setParams, LEARNERS_DEFAULTS);
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const titles = new Map(stats.data?.map((row) => [row.course, row.title]));
  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null }, "push", LEARNERS_DEFAULTS);
  const clear = () => {
    search.inputProps.onClear();
    setParams({ q: null, course: null, via: null, page: null }, "push");
  };
  return (
    <div className="flex flex-col gap-4">
      {stats.error && <LoadError locale={locale} message={stats.error} onRetry={stats.reload} />}
      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.course}</TableHead>
              {STAT_KEYS.map((key) => (
                <TableHead key={key} className="text-right last:pr-4">
                  {t.stats[key]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {!stats.data && !stats.error && <SkeletonRows rows={2} columns={STAT_KEYS.length + 1} />}
            {stats.data?.map((row) => (
              <TableRow key={row.course}>
                <TableCell className="py-3 pl-4">
                  <Button variant="link" className="h-auto p-0 text-ui font-medium text-foreground" aria-label={t.filter(row.title)} onClick={() => setFilter({ course: row.course })}>
                    {row.title}
                  </Button>
                  <p className="text-meta text-muted-foreground">{row.free ? t.free : t.paid}</p>
                </TableCell>
                {STAT_KEYS.map((key) => {
                  const isNotSold = row.free && (key === "bought" || key === "max" || key === "trial");
                  return (
                    <TableCell key={key} className={cn("text-right text-ui tabular-nums last:pr-4", key === "joined" ? "font-semibold text-foreground" : "text-muted-foreground")}>
                      {isNotSold ? "–" : number.format(statOf(row, key))}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="max-w-prose text-meta text-pretty text-muted-foreground">{t.note}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-learners-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.course} value={view.course} onChange={(course) => setFilter({ course })} options={[{ value: "all", label: t.all }, ...[...titles].map(([value, label]) => ({ value, label }))]} />
        <FilterSelect label={t.via} value={view.via} onChange={(via) => setFilter({ via })} options={LEARNER_VIAS.map((value) => ({ value, label: t.vias[value] }))} />
        {shown && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.count(number.format(shown.total))}</span>}
      </div>
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.who}</TableHead>
              <TableHead>{t.course}</TableHead>
              <TableHead>{t.via}</TableHead>
              <TableHead>{t.joinedAt}</TableHead>
              <TableHead>{t.progress}</TableHead>
              <TableHead className="pr-4">{t.last}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={6} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={6} message={hasLearnerFilters(view) ? t.empty : t.emptyAll} onClear={hasLearnerFilters(view) ? clear : undefined} />}
            {shown?.items.map((row) => (
              <TableRow key={`${row.course}-${row.userId}`}>
                <TableCell className="max-w-64 py-3 pl-4">
                  <Link href={pageHref(locale, "people", { user: String(row.userId) })} prefetch={false} className="block truncate text-ui font-medium text-foreground outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50" title={row.name || row.email}>
                    {row.name || row.email}
                  </Link>
                  {row.name && (
                    <p className="truncate text-meta text-muted-foreground" title={row.email}>
                      {row.email}
                    </p>
                  )}
                </TableCell>
                <TableCell className="max-w-56 text-ui text-foreground">
                  <span className="block truncate" title={titles.get(row.course)}>
                    {titles.get(row.course) ?? row.course}
                  </span>
                </TableCell>
                <TableCell className="text-ui whitespace-nowrap text-foreground">{t.vias[row.via]}</TableCell>
                <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{formatDate(locale, row.joinedAt, true)}</TableCell>
                <TableCell>
                  <p className="text-ui whitespace-nowrap text-foreground tabular-nums">{t.chapters(row.done, row.chapters)}</p>
                  <Progress value={donePercent(row)} aria-label={t.progress} className="mt-1.5 w-28" />
                </TableCell>
                <TableCell className="pr-4 text-ui whitespace-nowrap tabular-nums">
                  {row.lastChapter && row.lastReadAt ? (
                    <>
                      <span className="text-foreground">{t.chapter(row.lastChapter)}</span>
                      <span className="block text-meta text-muted-foreground">{formatDate(locale, row.lastReadAt, true)}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t.never}</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={LEARNERS_DEFAULTS} />}
    </div>
  );
}
