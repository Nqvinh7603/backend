"use client";

import { LoaderCircle, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { challengeStrings } from "@/features/challenge/strings";
import { WeeklyRanking } from "@/features/challenge/weekly-ranking";
import { localePath, type Locale } from "@/lib/i18n";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { isViewer, standingOn } from "./board";
import { BoardLearner } from "./board-learner";
import { profileStrings } from "./strings";
import type { LeaderboardPage, LeaderboardRow, MyLeaderboard } from "./types";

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
// thêm bảng Thử thách (tuần này / tuần trước, features/challenge/weekly-ranking.tsx). Từ 06/12/2026 mọi thành viên có học
// đều lên bảng bằng tên và ảnh (link chỉ khi hồ sơ công khai; trừ OWNER/ADMIN, ẩn hẳn khi tự tắt). Bảng công khai nên cache được; thành viên đăng nhập
// hỏi riêng /me/leaderboard (bí danh + hạng của mình) để đánh dấu dòng "Bạn" và hiện hạng khi dòng đó chưa tải.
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
  const { user } = useCurrentUser();
  const userId = user?.id;
  const [me, setMe] = useState<MyLeaderboard | null>(null);

  useEffect(() => {
    if (userId === undefined) return;
    let isCancelled = false;
    api<MyLeaderboard>("/me/leaderboard").then(
      (value) => !isCancelled && setMe(value),
      () => undefined,
    );
    return () => {
      isCancelled = true;
    };
  }, [userId]);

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
  const viewer = userId !== undefined ? me : null;
  const own = !isChallenge && viewer && !viewer.hidden ? standingOn(viewer, period === "all" ? "all" : "week", metric === "questions" ? "questions" : "streak") : null;
  const isOwnShown = Boolean(current?.rows.some((row) => isViewer(row, viewer)));
  const segment = <T extends string>(value: T, active: T, set: (value: T) => void, label: string) => (
    <button key={value} type="button" role="tab" aria-selected={value === active} onClick={() => set(value)} className={cn("h-9 cursor-pointer rounded-md px-3.5 text-ui font-medium transition-colors", value === active ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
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
            {current.rows.map((row) => {
              const isMe = isViewer(row, viewer);
              return (
                <tr key={row.position} className={cn(isMe && "bg-primary-light")} aria-current={isMe ? "true" : undefined}>
                  <td className={cn("py-3 text-item tabular-nums", isMe && "pl-2", row.rank <= 3 ? "text-primary" : "text-muted-foreground")}>{row.rank}</td>
                  <td className="py-3">
                    <BoardLearner locale={locale} person={row} isMe={isMe} />
                  </td>
                  <td className={cn("py-3 text-right text-item text-foreground tabular-nums", isMe && "pr-2")}>{row.value}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!isChallenge && current && !current.failed && viewer && !isOwnShown && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border border-border bg-card px-4 py-3">
          <span className="text-label text-muted-foreground">{text.you}</span>
          {viewer.hidden ? (
            <span className="text-ui text-muted-foreground">{text.youHidden}</span>
          ) : own ? (
            <>
              <span className="text-item text-foreground tabular-nums">{text.youRank(own.rank)}</span>
              <span className="text-ui text-muted-foreground">{viewer.username ? `@${viewer.username}` : user?.name ?? text.alias(viewer.alias)}</span>
              <span className="text-ui text-muted-foreground tabular-nums">
                {text.columns.value[`${period}${metric}`]}: {own.value}
              </span>
            </>
          ) : (
            <span className="text-ui text-muted-foreground">{text.youNotRanked}</span>
          )}
        </div>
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
