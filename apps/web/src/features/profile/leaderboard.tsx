"use client";

import { LoaderCircle, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/features/api/client";
import { challengeStrings } from "@/features/challenge/strings";
import { WeeklyRanking } from "@/features/challenge/weekly-ranking";
import { localePath, type Locale } from "@/lib/i18n";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { profileStrings } from "./strings";
import type { LeaderboardPage, LeaderboardRow } from "./types";

// "challenge" (05/12/2026): bảng điểm Thử thách hôm nay theo tuần; với nó, "last" = tuần trước (top 3) thay cho "Mọi lúc".
const PERIODS = ["week", "all", "last"] as const;
const METRICS = ["streak", "questions", "challenge"] as const;
type Period = (typeof PERIODS)[number];
type Metric = (typeof METRICS)[number];

// Khung tĩnh lúc chưa đọc được ?period=&metric= (Suspense): thanh chọn bảng + bảng chờ, cùng chiều cao với bản thật.
export function LeaderboardFallback() {
  return (
    <div className="mt-8 flex flex-col gap-4">
      <div className="h-[54px] border border-border bg-card" />
      <BoardSkeleton />
    </div>
  );
}

// Khung chờ cùng nhịp với bảng thật (hạng, avatar, tên, số), để bảng hiện ra không đẩy trang.
function BoardSkeleton() {
  return (
    <div aria-busy="true" className="border-y border-border">
      <div className="flex h-10 items-center border-b border-border">
        <Skeleton className="h-3 w-24" />
      </div>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex h-14 items-center gap-4 border-b border-border last:border-b-0">
          <Skeleton className="h-4 w-6" />
          <Skeleton className="size-8 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-20" />
          </div>
          <Skeleton className="h-4 w-8" />
        </div>
      ))}
    </div>
  );
}

// Bốn bảng học tập (tuần / mọi lúc × chuỗi ngày / câu hỏi), 20 dòng mỗi lần, "Xem thêm" theo con trỏ vị trí;
// thêm bảng Thử thách (tuần này / tuần trước, features/challenge/weekly-ranking.tsx).
export function Leaderboard({ locale }: { locale: Locale }) {
  const text = profileStrings(locale).board;
  const challengeText = challengeStrings(locale);
  // Bảng đang xem trong URL (?period=all&metric=questions): chia sẻ được, Back về bảng trước.
  const [params, setParams] = useUrlParams();
  const metric = readEnum<Metric>(params, "metric", METRICS, "streak");
  const isChallenge = metric === "challenge";
  const rawPeriod = readEnum<Period>(params, "period", PERIODS, "week");
  // Mỗi bảng chỉ có hai kỳ: học tập tuần / mọi lúc, thử thách tuần này / tuần trước; kỳ lạ thì về tuần này.
  const period: Period = isChallenge ? (rawPeriod === "last" ? "last" : "week") : rawPeriod === "last" ? "week" : rawPeriod;
  const setPeriod = (value: Period) => setParams({ period: value }, "push", { period: "week" });
  const setMetric = (value: Metric) => setParams({ metric: value, period: (value === "challenge") === isChallenge ? period : "week" }, "push", { metric: "streak", period: "week" });
  const [attempt, setAttempt] = useState(0);
  const key = `${period}:${metric}:${attempt}`;
  const [result, setResult] = useState<{ key: string; rows: LeaderboardRow[]; cursor: number | null; computedAt?: string | null; failed?: boolean } | null>(null);
  const [isMoreLoading, setMoreLoading] = useState(false);

  useEffect(() => {
    if (metric === "challenge") return;
    let isCancelled = false;
    api<LeaderboardPage>(`/leaderboard?period=${period}&metric=${metric}`).then(
      (page) => !isCancelled && setResult({ key: `${period}:${metric}:${attempt}`, rows: page.items, cursor: page.nextCursor ?? null, computedAt: page.computedAt }),
      () => !isCancelled && setResult({ key: `${period}:${metric}:${attempt}`, rows: [], cursor: null, failed: true }),
    );
    return () => {
      isCancelled = true;
    };
  }, [period, metric, attempt]);

  async function more() {
    if (!result?.cursor) return;
    setMoreLoading(true);
    try {
      const page = await api<LeaderboardPage>(`/leaderboard?period=${period}&metric=${metric}&cursor=${result.cursor}`);
      setResult({ ...result, rows: [...result.rows, ...page.items], cursor: page.nextCursor ?? null });
    } catch {
      toast.error(text.failed);
    } finally {
      setMoreLoading(false);
    }
  }

  const current = result?.key === key ? result : null;
  const segment = <T extends string>(value: T, active: T, set: (value: T) => void, label: string) => (
    <button key={value} type="button" role="tab" aria-selected={value === active} onClick={() => set(value)} className={cn("h-9 cursor-pointer px-3.5 text-ui font-medium transition-colors", value === active ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
      {label}
    </button>
  );

  return (
    <div className="mt-8 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card p-2">
        <div role="tablist" aria-label={text.title} className="flex">
          {segment<Period>("week", period, setPeriod, text.week)}
          {isChallenge ? segment<Period>("last", period, setPeriod, challengeText.ranking.previous) : segment<Period>("all", period, setPeriod, text.all)}
        </div>
        <div role="tablist" className="flex">
          {segment<Metric>("streak", metric, setMetric, text.streak)}
          {segment<Metric>("questions", metric, setMetric, text.questions)}
          {segment<Metric>("challenge", metric, setMetric, challengeText.ranking.tab)}
        </div>
      </div>
      {isChallenge ? (
        <WeeklyRanking locale={locale} period={period === "last" ? "last" : "week"} />
      ) : !current ? (
        <BoardSkeleton />
      ) : current.failed ? (
        <div role="alert" className="flex flex-col items-center gap-4 border border-border bg-card p-8 text-center">
          <p className="text-ui text-muted-foreground">{text.failed}</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw />
            {text.retry}
          </Button>
        </div>
      ) : current.rows.length === 0 ? (
        <div className="flex flex-col items-center gap-4 border border-border bg-card p-8 text-center">
          <p className="text-ui text-muted-foreground">{text.empty}</p>
          <Button asChild variant="outline" size="sm">
            <a href={localePath(locale, "/interview/review/")}>{text.startLearning}</a>
          </Button>
        </div>
      ) : (
        <table className="w-full border-y border-border text-left">
          <thead>
            <tr className="border-b border-border text-label text-muted-foreground">
              <th scope="col" className="w-16 py-2.5">
                {text.columns.rank}
              </th>
              <th scope="col" className="py-2.5">
                {text.columns.learner}
              </th>
              <th scope="col" className="py-2.5 text-right">
                {text.columns.value[`${period}${metric}`]}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {current.rows.map((row) => (
              <tr key={row.position}>
                <td className={cn("py-3 text-item tabular-nums", row.rank <= 3 ? "text-primary" : "text-muted-foreground")}>{row.rank}</td>
                <td className="py-3">
                  <a href={localePath(locale, `/u/${row.username}/`)} className="group flex min-w-0 items-center gap-3">
                    <Avatar className="size-8 shrink-0">
                      {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                      <AvatarFallback className="text-meta font-semibold">{(row.name ?? row.username).charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0">
                      <span className="block truncate text-ui font-semibold text-foreground group-hover:text-primary" title={row.name ?? row.username}>{row.name ?? row.username}</span>
                      <span className="block truncate text-meta text-muted-foreground">@{row.username}</span>
                    </span>
                  </a>
                </td>
                <td className="py-3 text-right text-item text-foreground tabular-nums">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!isChallenge && current?.cursor ? (
          <Button variant="outline" disabled={isMoreLoading} aria-busy={isMoreLoading} onClick={more}>
            {isMoreLoading && <LoaderCircle className="animate-spin" />}
            {text.more}
          </Button>
        ) : (
          <span />
        )}
        {!isChallenge && current?.computedAt && <p className="text-meta text-muted-foreground">{text.computed(new Date(current.computedAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-US", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }))}</p>}
      </div>
      <p className="border-t border-border pt-4 text-desc text-muted-foreground">
        {text.join}{" "}
        <a href={localePath(locale, "/me/")} className="font-semibold text-primary hover:underline">
          {text.joinLink}
        </a>
      </p>
    </div>
  );
}
