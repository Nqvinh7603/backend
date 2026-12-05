"use client";

import { Check, Flame, Link2, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { challengeShareUrl, formatScore, rankingHref, untilNext, type ChallengeStanding, type ChallengeToday } from "./challenge";
import { challengeStrings } from "./strings";

// Chuỗi thử thách: ngọn lửa + số ngày, màu amber của brand (DESIGN.md: chỉ cho số chuỗi). 0 ngày thì xám.
export function StreakMark({ locale, streak, className }: { locale: Locale; streak: number; className?: string }) {
  const text = challengeStrings(locale);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-ui font-semibold tabular-nums", streak > 0 ? "text-brand-accent" : "text-muted-foreground", className)} title={text.streakLabel}>
      <Flame className="size-4" aria-hidden />
      {text.streak(streak)}
    </span>
  );
}

// Nhãn loại thử thách (chữ thường, không pill): "Trắc nghiệm", "Sửa code AI", kèm "Cuối tuần, câu dễ".
export function KindLabel({ locale, today }: { locale: Locale; today: ChallengeToday }) {
  const text = challengeStrings(locale);
  return (
    <span className="text-label text-muted-foreground">
      {text.kinds[today.kind]}
      {today.easy && today.kind === "quiz" ? <span className="ml-3">{text.easy}</span> : null}
    </span>
  );
}

// "Quay lại ngày mai: Sửa code AI", còn bao lâu tới 0 giờ (đếm phút, tự cập nhật mỗi phút).
export function ComeBack({ locale, today, correct }: { locale: Locale; today: ChallengeToday; correct: boolean }) {
  const text = challengeStrings(locale);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const left = now === null ? null : untilNext(today.endsAt, now);
  return (
    <div className="flex items-start gap-3">
      <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center border", correct ? "border-success bg-success text-white" : "border-border-strong text-muted-foreground")} aria-hidden>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <span className="min-w-0">
        <span className="block text-item text-foreground">{correct ? text.doneCorrect : text.doneWrong}</span>
        <span className="mt-0.5 block text-desc text-muted-foreground">
          {text.comeBack(text.kinds[today.tomorrowKind])}
          {left && <span className="tabular-nums">, {text.opensIn(left.hours, left.minutes)}</span>}
        </span>
      </span>
    </div>
  );
}

// Nút chia sẻ kín đáo: chép link trang thử thách kèm ?ref=challenge-share.
export function ShareChallenge({ locale, className }: { locale: Locale; className?: string }) {
  const text = challengeStrings(locale);
  const { isCopied, copy } = useCopy();
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("text-muted-foreground", className)}
      onClick={async () => {
        if (!(await copy(challengeShareUrl(locale)))) toast.error(text.copyFailed);
      }}
    >
      {isCopied ? <Check /> : <Link2 />}
      {isCopied ? text.copied : text.share}
    </Button>
  );
}

// "Hạng tuần này #7  4 điểm" dẫn tới bảng xếp hạng (không nối bằng dấu chấm giữa: DESIGN.md).
export function WeekLine({ locale, week, className }: { locale: Locale; week: ChallengeStanding; className?: string }) {
  const text = challengeStrings(locale);
  return (
    <Link href={rankingHref(locale)} prefetch={false} className={cn("group inline-flex min-h-6 items-center gap-2 text-ui", className)}>
      <Trophy className="size-4 text-muted-foreground" aria-hidden />
      <span className="text-muted-foreground">{text.weekRank}</span>
      {week.rank !== null ? (
        <>
          <span className="font-semibold text-foreground tabular-nums">{text.weekRankValue(week.rank)}</span>
          <span className="text-muted-foreground tabular-nums">{text.points(formatScore(week.score, locale))}</span>
        </>
      ) : (
        <span className="text-muted-foreground">{text.noPoints}</span>
      )}
      <span className="font-semibold text-primary group-hover:underline">{text.viewRanking}</span>
    </Link>
  );
}
