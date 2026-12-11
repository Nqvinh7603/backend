"use client";

import { ChevronRight, Code2, Gauge, ShoppingCart, Target, UserCheck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { levelTestStrings } from "@/features/level-test/strings";
import type { LevelTestArea } from "@/features/level-test/scoring";
import { vietnamDate } from "@/features/pro/protected-answer";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { SegmentedTabs, SkeletonRows } from "./data-table";
import { LT_OVERVIEW_DEFAULTS, LT_RANGES, rangeDays, rangeQuery, readRange, secondsLabel, topicLabel, type LtRange, type LtSummary, type LtTopic } from "./level-test-admin";
import { LoadError } from "./list-states";
import { pageHref } from "./sections";
import { useResource } from "./use-resource";

const TEXT = {
  vi: {
    rangeLabel: "Khoảng thời gian",
    ranges: { "7d": "7 ngày", "30d": "30 ngày", all: "Tất cả" } satisfies Record<LtRange, string>,
    rangeNote: "Tính theo ngày bắt đầu bài (giờ Việt Nam).",
    started: "Bài bắt đầu",
    finished: "Nộp bài",
    finishRate: (rate: number) => `${rate}% số bài bắt đầu`,
    members: "Thành viên làm bài",
    average: "Điểm trung bình",
    averageHint: "bài đã nộp, thang 100",
    levels: "Cấp độ",
    levelsHint: "Junior · Middle · Senior",
    code: "Vòng 2 (code)",
    codeHint: (passed: number, rate: number) => `${passed} bài qua hết test · ${rate}%`,
    conversion: "Mua Pro/Max trong 7 ngày",
    conversionHint: (rate: number, total: number) => `${rate}% của ${total} người nộp bài lần đầu`,
    topics: "Theo chủ đề",
    topicsNote: "Câu vòng 1 đã trả lời hoặc hết giờ, chủ đề yếu nhất ở trên.",
    topic: "Chủ đề",
    area: "Mảng",
    percent: "Đúng",
    answers: "Số câu",
    time: "TG trả lời TB",
    noAnswers: "chưa có",
    openAttempts: "Xem bài làm",
  },
  en: {
    rangeLabel: "Range",
    ranges: { "7d": "7 days", "30d": "30 days", all: "All" } satisfies Record<LtRange, string>,
    rangeNote: "By the day an attempt started (Vietnam time).",
    started: "Attempts started",
    finished: "Finished",
    finishRate: (rate: number) => `${rate}% of started`,
    members: "Members who took it",
    average: "Average score",
    averageHint: "finished attempts, out of 100",
    levels: "Levels",
    levelsHint: "Junior · Middle · Senior",
    code: "Round 2 (code)",
    codeHint: (passed: number, rate: number) => `${passed} passed every test · ${rate}%`,
    conversion: "Bought Pro/Max within 7 days",
    conversionHint: (rate: number, total: number) => `${rate}% of ${total} first-time finishers`,
    topics: "By topic",
    topicsNote: "Round-1 questions answered or timed out, weakest topic first.",
    topic: "Topic",
    area: "Area",
    percent: "Right",
    answers: "Answers",
    time: "Avg answer time",
    noAnswers: "none yet",
    openAttempts: "See attempts",
  },
} satisfies Record<Locale, unknown>;

// Tab Tổng quan của mục Kiểm tra trình độ (11/12/2026): ô số liệu của khoảng ?range= (7 / 30 ngày / tất cả) và bảng 14 chủ
// đề, yếu nhất trước. Số do API tính trong Postgres (GET /admin/level-test/summary, /topics).
export function LevelTestOverview({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [params, setParams] = useUrlParams();
  const range = readRange(params);
  const today = vietnamDate();
  const query = rangeQuery(range, today);
  const summary = useResource<LtSummary>(`/admin/level-test/summary${query}`);
  const topics = useResource<LtTopic[]>(`/admin/level-test/topics${query}`);
  const days = rangeDays(range, today);
  const attemptsHref = pageHref(locale, "levelTestAttempts", days ?? undefined);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedTabs label={t.rangeLabel} value={range} onChange={(value) => setParams({ range: value }, "push", LT_OVERVIEW_DEFAULTS)} options={LT_RANGES.map((value) => ({ value, label: t.ranges[value] }))} />
        <span className="text-meta text-muted-foreground">{t.rangeNote}</span>
      </div>
      {summary.error && !summary.data ? <LoadError locale={locale} message={summary.error} onRetry={summary.reload} /> : <SummaryCards locale={locale} summary={summary.data} />}
      <section aria-labelledby="lt-admin-topics" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 id="lt-admin-topics" className="text-subhead text-foreground">
            {t.topics}
          </h2>
          <span className="flex-1 text-meta text-muted-foreground">{t.topicsNote}</span>
          <Link href={attemptsHref} className="inline-flex min-h-6 items-center gap-0.5 text-ui font-semibold text-primary hover:underline">
            {t.openAttempts}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
        {topics.error && !topics.data ? <LoadError locale={locale} message={topics.error} onRetry={topics.reload} /> : <TopicsTable locale={locale} topics={topics.data} />}
      </section>
    </div>
  );
}

function SummaryCards({ locale, summary }: { locale: Locale; summary?: LtSummary }) {
  const t = TEXT[locale];
  const number = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 });
  if (!summary) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 7 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2 border border-border bg-card p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
    );
  }
  const cards: { key: string; icon: LucideIcon; label: string; value: string; hint?: string }[] = [
    { key: "started", icon: Target, label: t.started, value: number.format(summary.started) },
    { key: "finished", icon: UserCheck, label: t.finished, value: number.format(summary.finished), hint: t.finishRate(summary.finishRate) },
    { key: "members", icon: Users, label: t.members, value: number.format(summary.members) },
    { key: "average", icon: Gauge, label: t.average, value: summary.averageScore === null ? "—" : number.format(summary.averageScore), hint: t.averageHint },
    { key: "levels", icon: Gauge, label: t.levels, value: `${number.format(summary.levels.junior)} · ${number.format(summary.levels.middle)} · ${number.format(summary.levels.senior)}`, hint: t.levelsHint },
    { key: "code", icon: Code2, label: t.code, value: number.format(summary.code.attempts), hint: t.codeHint(summary.code.allPassed, summary.code.passRate) },
    { key: "conversion", icon: ShoppingCart, label: t.conversion, value: number.format(summary.conversion.buyers), hint: t.conversionHint(summary.conversion.rate, summary.conversion.firstFinishers) },
  ];
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <div key={card.key} className="flex flex-col border border-border bg-card p-4">
          <dt className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
            {card.label}
            <span className="grid size-8 place-items-center bg-muted text-foreground" aria-hidden>
              <card.icon className="size-4" />
            </span>
          </dt>
          <dd className="mt-2 text-stat text-foreground tabular-nums">{card.value}</dd>
          {card.hint && <dd className="text-meta text-muted-foreground tabular-nums">{card.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

function TopicsTable({ locale, topics }: { locale: Locale; topics?: LtTopic[] }) {
  const t = TEXT[locale];
  const areas = levelTestStrings(locale).areas as Record<string, string>;
  const number = new Intl.NumberFormat(intlLocale(locale));
  return (
    <div className="max-w-full overflow-x-auto border border-border bg-card">
      <Table className="min-w-[40rem]">
        <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">{t.topic}</TableHead>
            <TableHead>{t.area}</TableHead>
            <TableHead className="w-[38%]">{t.percent}</TableHead>
            <TableHead className="text-right">{t.answers}</TableHead>
            <TableHead className="pr-4 text-right">{t.time}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {!topics && <SkeletonRows rows={6} columns={5} />}
          {topics?.map((row) => {
            const isEmpty = row.answers === 0;
            return (
              <TableRow key={row.topic} className="hover:bg-transparent">
                <TableCell className="py-2.5 pl-4 font-medium text-foreground">{topicLabel(row.topic)}</TableCell>
                <TableCell className="text-muted-foreground">{areas[row.area as LevelTestArea] ?? row.area}</TableCell>
                <TableCell>
                  {isEmpty ? (
                    <span className="text-meta text-muted-foreground">{t.noAnswers}</span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 bg-muted" aria-hidden>
                        <div className={cn("h-full", row.percent < 40 ? "bg-destructive" : row.percent < 65 ? "bg-warning" : "bg-primary")} style={{ width: `${Math.max(2, row.percent)}%` }} />
                      </div>
                      <span className="w-10 text-right text-ui font-semibold tabular-nums">{row.percent}%</span>
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">{isEmpty ? "—" : `${number.format(row.correct)}/${number.format(row.answers)}`}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums text-muted-foreground">{secondsLabel(row.averageMillis, locale)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
