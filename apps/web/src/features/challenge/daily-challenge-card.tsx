"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/lib/i18n";
import { challengePath, challengeTitle, challengeView, exerciseHref } from "./challenge";
import { ComeBack, KindLabel, ShareChallenge, StreakMark, WeekLine } from "./challenge-parts";
import { challengeStrings } from "./strings";
import { useChallenge } from "./use-challenge";

// Thẻ "Thử thách hôm nay" ở Hôm nay (thành viên, ngay dưới bảng Bắt đầu): loại + tên mục, chuỗi thử thách, nút làm
// (trắc nghiệm mở trang thử thách, sửa code mở bài tập), xong thì "Quay lại ngày mai" + chép link mời. Dòng cuối là
// hạng tuần. Không tải được hay hôm nay không có thì thẻ không hiện: Hôm nay vẫn đủ ba việc chính.
export function DailyChallengeCard({ locale }: { locale: Locale }) {
  const text = challengeStrings(locale);
  const { today, status, guest, isMember } = useChallenge("home");
  const view = challengeView({ today, status, isMember, guest });
  if (!isMember || view === "none" || (view !== "loading" && !status)) return null;

  return (
    <section aria-labelledby="challenge-title" className="mt-8 border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 pt-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="challenge-title" className="text-subhead text-foreground">
            {text.title}
          </h2>
          {today && <KindLabel locale={locale} today={today} />}
        </div>
        {status && <StreakMark locale={locale} streak={status.streak} className="mt-1" />}
      </header>
      <div className="px-5 py-4 sm:px-6">
        {view === "loading" || !today ? (
          <div aria-busy="true" className="flex flex-col gap-2 py-1">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/3" />
          </div>
        ) : view === "done" ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <ComeBack locale={locale} today={today} correct={Boolean(status?.correct)} />
            <ShareChallenge locale={locale} className="-ml-3 self-start sm:ml-0 sm:self-auto" />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
            <div className="min-w-0">
              <p className="line-clamp-2 text-item text-foreground">{challengeTitle(today, locale)}</p>
              {today.kind === "code" && <p className="mt-0.5 text-desc text-muted-foreground">{text.codeHint}</p>}
            </div>
            <Button asChild className="justify-self-start">
              <Link href={today.kind === "quiz" ? challengePath(locale) : exerciseHref(locale, today.item)} prefetch={false}>
                {today.kind === "quiz" ? text.start : text.openExercise}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        )}
      </div>
      {status && (
        <footer className="border-t border-border px-5 py-2.5 sm:px-6">
          <WeekLine locale={locale} week={status.week} className="flex-wrap" />
        </footer>
      )}
    </section>
  );
}
