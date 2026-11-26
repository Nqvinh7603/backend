"use client";

import { useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { profileStrings } from "./strings";
import type { LeaderboardPage, LeaderboardRow } from "./types";

type Period = "week" | "all";
type Metric = "streak" | "questions";

// Bốn bảng (tuần / mọi lúc × chuỗi ngày / câu hỏi), 20 dòng mỗi lần, "Xem thêm" theo con trỏ vị trí.
export function Leaderboard({ locale }: { locale: Locale }) {
  const text = profileStrings(locale).board;
  const [period, setPeriod] = useState<Period>("week");
  const [metric, setMetric] = useState<Metric>("streak");
  const key = `${period}:${metric}`;
  const [result, setResult] = useState<{ key: string; rows: LeaderboardRow[]; cursor: number | null; computedAt?: string | null; failed?: boolean } | null>(null);
  const [isMoreLoading, setMoreLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    api<LeaderboardPage>(`/leaderboard?period=${period}&metric=${metric}`).then(
      (page) => !isCancelled && setResult({ key: `${period}:${metric}`, rows: page.items, cursor: page.nextCursor ?? null, computedAt: page.computedAt }),
      () => !isCancelled && setResult({ key: `${period}:${metric}`, rows: [], cursor: null, failed: true }),
    );
    return () => {
      isCancelled = true;
    };
  }, [period, metric]);

  async function more() {
    if (!result?.cursor) return;
    setMoreLoading(true);
    try {
      const page = await api<LeaderboardPage>(`/leaderboard?period=${period}&metric=${metric}&cursor=${result.cursor}`);
      setResult({ ...result, rows: [...result.rows, ...page.items], cursor: page.nextCursor ?? null });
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
          {segment<Period>("all", period, setPeriod, text.all)}
        </div>
        <div role="tablist" className="flex">
          {segment<Metric>("streak", metric, setMetric, text.streak)}
          {segment<Metric>("questions", metric, setMetric, text.questions)}
        </div>
      </div>
      {!current ? (
        <div className="h-64 animate-pulse border border-border bg-card" />
      ) : current.failed ? (
        <p className="border border-border bg-card p-8 text-center text-ui text-muted-foreground">{text.failed}</p>
      ) : current.rows.length === 0 ? (
        <p className="border border-border bg-card p-8 text-center text-ui text-muted-foreground">{text.empty}</p>
      ) : (
        <table className="w-full border-y border-border text-left">
          <thead>
            <tr className="border-b border-border text-label text-muted-foreground uppercase">
              <th scope="col" className="w-16 py-2.5 font-extrabold">
                {text.columns.rank}
              </th>
              <th scope="col" className="py-2.5 font-extrabold">
                {text.columns.learner}
              </th>
              <th scope="col" className="py-2.5 text-right font-extrabold">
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
                      <span className="block truncate text-ui font-semibold text-foreground group-hover:text-primary">{row.name ?? row.username}</span>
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
        {current?.cursor ? (
          <Button variant="outline" disabled={isMoreLoading} onClick={more}>
            {text.more}
          </Button>
        ) : (
          <span />
        )}
        {current?.computedAt && <p className="text-meta text-muted-foreground">{text.computed(new Date(current.computedAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }))}</p>}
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
