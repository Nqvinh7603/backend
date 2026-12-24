"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { useCurrentUser } from "@/features/auth/current-user";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fetchBoard } from "./api";
import { formatDuration, levelLabel, toLevel, type Board } from "./scoring";
import { levelTestStrings } from "./strings";

// Bảng xếp hạng tuần (thứ Hai – Chủ nhật giờ Việt Nam): bài đã xác thực của thành viên Pro, theo điểm rồi thời gian ngắn hơn.
// Một bảng gọn (hạng, người, cấp độ, điểm, thời gian), dòng của chính mình tô nhạt; trên điện thoại ẩn cột thời gian.
export function LeaderboardScreen({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const { user } = useCurrentUser();
  const [week, setWeek] = useState<"current" | "previous">("current");
  const [board, setBoard] = useState<{ week: string; data: Board } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    fetchBoard(week)
      .then((data) => !isCancelled && setBoard({ week, data }))
      .catch(() => !isCancelled && setFailed(true));
    return () => {
      isCancelled = true;
    };
  }, [week]);

  const date = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit" });
  const data = board?.week === week ? board.data : null;
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex gap-0.5 rounded-lg border border-border bg-card p-0.5" role="tablist">
          {(["current", "previous"] as const).map((key) => (
            <button key={key} type="button" role="tab" aria-selected={week === key} onClick={() => setWeek(key)} className={cn("rounded-md px-4 py-1.5 text-ui font-semibold", week === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {key === "current" ? t.boardThisWeek : t.boardLastWeek}
            </button>
          ))}
        </div>
        {data && (
          <span className="text-meta tabular-nums text-muted-foreground">
            {date.format(new Date(data.weekStart))} – {date.format(new Date(data.weekEnd))}
          </span>
        )}
      </div>
      <div className="mt-4 overflow-clip rounded-2xl border border-border bg-card">
        {failed ? (
          <p className="p-5 text-ui text-muted-foreground">{t.error}</p>
        ) : !data ? (
          <p className="p-5 text-ui text-muted-foreground">{t.loading}</p>
        ) : data.rows.length === 0 ? (
          <p className="p-5 text-ui text-muted-foreground">{t.boardEmpty}</p>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border text-caption text-muted-foreground">
                <th className="w-16 px-4 py-2.5 font-medium">{t.boardRank}</th>
                <th className="px-4 py-2.5 font-medium">{t.boardName}</th>
                <th className="px-4 py-2.5 font-medium">{t.boardLevel}</th>
                <th className="px-4 py-2.5 text-right font-medium">{t.boardScore}</th>
                <th className="hidden px-4 py-2.5 text-right font-medium sm:table-cell">{t.boardTime}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.rows.map((row) => {
                const isMe = user?.id === row.userId;
                const level = toLevel(row.level);
                const name = row.name ?? row.alias;
                return (
                  <tr key={row.publicId} className={cn(isMe && "bg-primary/5")}>
                    <td className={cn("px-4 py-3 text-ui font-bold tabular-nums", row.rank <= 3 ? "text-primary" : "text-foreground")}>{row.rank}</td>
                    <td className="px-4 py-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar className="size-7">
                          {row.avatarUrl && <AvatarImage src={row.avatarUrl} alt="" />}
                          <MemberFallback id={row.userId} name={name} className="text-caption" />
                        </Avatar>
                        {row.username ? (
                          <Link href={localePath(locale, `/u/${row.username}/`)} className="min-w-0 truncate text-ui text-foreground hover:text-primary">
                            {name}
                          </Link>
                        ) : (
                          <span className="min-w-0 truncate text-ui text-foreground">{name}</span>
                        )}
                        {isMe && <span className="shrink-0 text-meta text-muted-foreground">({t.boardYou})</span>}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ui text-foreground">{level ? levelLabel(level) : row.level}</td>
                    <td className="px-4 py-3 text-right text-ui font-semibold tabular-nums text-foreground">{row.score}</td>
                    <td className="hidden px-4 py-3 text-right text-ui tabular-nums text-muted-foreground sm:table-cell">{formatDuration(row.seconds)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
