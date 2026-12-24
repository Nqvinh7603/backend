"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { reportFunnel } from "@/features/activation/funnel";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { isViewer } from "@/features/profile/board";
import { BoardLearner } from "@/features/profile/board-learner";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { challengePath, formatScore, type ChallengeStatus, type RankingPage, type RankingRow } from "./challenge";
import { challengeStrings } from "./strings";

function shortDate(day: string, locale: Locale) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(intlLocale(locale), { day: "2-digit", month: "2-digit", timeZone: "UTC" });
}

// Bảng "Thử thách" trong trang Bảng xếp hạng: tuần này (top 20) hay tuần trước (top 3, đã chốt). Cùng luật tên với bảng
// học tập (mọi thành viên trừ người tự ẩn; tên thật chỉ khi hồ sơ công khai, không thì bí danh; không email: API lọc).
// Thành viên thấy dòng của mình được đánh dấu "Bạn", và hạng, điểm của mình dưới bảng kể cả khi ngoài top 20.
export function WeeklyRanking({ locale, period }: { locale: Locale; period: "week" | "last" }) {
  const text = challengeStrings(locale);
  const t = text.ranking;
  const { user } = useCurrentUser();
  const userId = user?.id;
  const [attempt, setAttempt] = useState(0);
  const key = `${period}:${attempt}`;
  const [result, setResult] = useState<{ key: string; page?: RankingPage; failed?: boolean } | null>(null);
  const [me, setMe] = useState<ChallengeStatus | null>(null);

  useEffect(() => {
    let isCancelled = false;
    api<RankingPage>(`/challenge/ranking?week=${period === "last" ? "previous" : "current"}`).then(
      (page) => !isCancelled && setResult({ key: `${period}:${attempt}`, page }),
      () => !isCancelled && setResult({ key: `${period}:${attempt}`, failed: true }),
    );
    return () => {
      isCancelled = true;
    };
  }, [period, attempt]);

  useEffect(() => {
    if (userId === undefined) return;
    reportFunnel("ranking_viewed");
    api<ChallengeStatus>("/challenge/me").then(setMe, () => undefined);
  }, [userId]);

  const current = result?.key === key ? result : null;
  const page = current?.page;
  const own = period === "week" && me ? me.week : null;
  // Dòng của mình: khớp bí danh khi ẩn danh; khi có tên thì khớp hạng tuần này (API tính hạng của mình cùng thứ tự với bảng).
  const viewer = me ? { alias: me.week.alias } : null;
  const isMine = (row: RankingRow) => isViewer(row, viewer) || Boolean(own?.listed && own.rank !== null && own.rank === row.rank);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-desc text-muted-foreground">
        {page ? `${t.range(shortDate(page.from, locale), shortDate(page.to, locale))}. ` : ""}
        {period === "last" ? t.previousLead : t.rule}
      </p>
      {!current ? (
        <div aria-busy="true" className="rounded-2xl border border-border bg-card px-4">
          {Array.from({ length: period === "last" ? 3 : 6 }, (_, index) => (
            <div key={index} className="flex h-14 items-center gap-4 border-b border-border last:border-b-0">
              <Skeleton className="h-4 w-6" />
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 w-36 flex-1" />
              <Skeleton className="h-4 w-8" />
            </div>
          ))}
        </div>
      ) : current.failed || !page ? (
        <div role="alert" className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-ui text-muted-foreground">{t.failed}</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCw />
            {text.retry}
          </Button>
        </div>
      ) : page.items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-ui text-muted-foreground">{period === "last" ? t.emptyPrevious : t.empty}</p>
          {period === "week" && (
            <Button asChild variant="outline" size="sm">
              <Link href={challengePath(locale)} prefetch={false}>
                {text.title}
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-clip rounded-2xl border border-border bg-card">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border text-label text-muted-foreground">
                <th scope="col" className="w-16 py-2.5 pl-4">
                  {t.columns.rank}
                </th>
                <th scope="col" className="py-2.5">
                  {t.columns.learner}
                </th>
                <th scope="col" className="py-2.5 pr-4 text-right">
                  {t.columns.score}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {page.items.map((row) => {
                const isMe = isMine(row);
                return (
                  <tr key={row.username ?? row.alias ?? row.rank} className={cn(isMe && "bg-primary-light")} aria-current={isMe ? "true" : undefined}>
                    <td className={cn("py-3 pl-4 text-item tabular-nums", row.rank <= 3 ? "text-primary" : "text-muted-foreground")}>{row.rank}</td>
                    <td className="py-3">
                      <BoardLearner locale={locale} person={row} isMe={isMe} detail={t.days(row.days)} />
                    </td>
                    <td className="py-3 pr-4 text-right text-item text-foreground tabular-nums">{formatScore(row.score, locale)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {own && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-2xl border border-border bg-card px-4 py-3">
          <span className="flex items-center gap-3">
            <span className="text-label text-muted-foreground">{t.you}</span>
            {own.rank !== null ? (
              <>
                <span className="text-item text-foreground tabular-nums">#{own.rank}</span>
                <span className="text-ui text-muted-foreground tabular-nums">
                  {text.points(formatScore(own.score, locale))}, {t.days(own.days)}
                </span>
              </>
            ) : (
              <span className="text-ui text-muted-foreground">{t.youNoPoints}</span>
            )}
          </span>
          {!own.listed && <span className="text-desc text-muted-foreground">{t.youPrivate}</span>}
        </div>
      )}
    </div>
  );
}
