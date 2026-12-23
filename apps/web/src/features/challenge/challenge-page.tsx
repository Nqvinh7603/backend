"use client";

import { ArrowRight, BookOpen, RotateCw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { localePath, type Locale } from "@/lib/i18n";
import { challengeSignupHref, challengeTitle, challengeView, exerciseHref } from "./challenge";
import { ComeBack, KindLabel, ShareChallenge, StreakMark, WeekLine } from "./challenge-parts";
import { ChallengeQuiz } from "./challenge-quiz";
import { challengeStrings } from "./strings";
import { useChallenge } from "./use-challenge";

// Trang /thu-thach/ (/en/challenge/), mở cho khách: câu trắc nghiệm làm ngay tại trang; ngày sửa code thì dẫn tới bài
// tập (khách: mời tạo tài khoản). Làm xong: thành viên thấy chuỗi + "Quay lại ngày mai" + hạng tuần; khách thấy lời mời
// tạo tài khoản (giữ ?next về đây, kết quả hôm nay được gửi lên sau khi đăng ký) và nút chép link mời.
export function ChallengePage({ locale }: { locale: Locale }) {
  const text = challengeStrings(locale);
  const { today, status, guest, isMember, isUserLoading, failed, retry, answerQuiz } = useChallenge("page");
  const view = challengeView({ today, status, isMember, guest });

  if (failed) {
    return (
      <div role="alert" className="mt-8 flex flex-col items-center gap-4 border border-border bg-card p-8 text-center">
        <p className="text-ui text-muted-foreground">{text.failed}</p>
        <Button variant="outline" size="sm" onClick={retry}>
          <RotateCw />
          {text.retry}
        </Button>
      </div>
    );
  }
  if (view === "none") return <p className="mt-8 border border-border bg-card p-8 text-center text-ui text-muted-foreground">{text.none}</p>;
  if (view === "loading" || isUserLoading || !today) {
    return (
      <div aria-busy="true" className="mt-8 flex flex-col gap-3 border border-border bg-card p-5 sm:p-7">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-6 w-3/4" />
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  const result = view === "done" ? { correct: Boolean(status?.correct) } : view === "guestDone" && guest ? { correct: guest.correct } : null;
  const isAnswered = result !== null;

  return (
    <div className="mt-8 flex flex-col gap-6">
      <article className="overflow-clip rounded-2xl border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-5 py-3 sm:px-7">
          <KindLabel locale={locale} today={today} />
          {status && <StreakMark locale={locale} streak={status.streak} />}
        </header>
        <div className="p-5 sm:p-7">
          {today.kind === "quiz" ? (
            <ChallengeQuiz locale={locale} today={today} result={result} onAnswer={answerQuiz} />
          ) : (
            <div>
              <h2 className="text-subhead text-pretty text-foreground">{challengeTitle(today, locale)}</h2>
              <p className="mt-1.5 text-desc text-muted-foreground">{isMember ? text.codeHint : text.guestCode}</p>
              {!isAnswered && (
                <Button asChild className="mt-5">
                  <Link href={isMember ? exerciseHref(locale, today.item) : challengeSignupHref(locale)} prefetch={false}>
                    {isMember ? text.openExercise : text.signup}
                    <ArrowRight />
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>
        {isAnswered && (
          <footer className="flex flex-col gap-4 border-t border-border px-5 py-4 sm:px-7">
            {isMember ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <ComeBack locale={locale} today={today} correct={result.correct} />
                <ShareChallenge locale={locale} className="-ml-3 self-start sm:ml-0 sm:self-auto" />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-body text-foreground">{text.guestKeep}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild>
                    <Link href={challengeSignupHref(locale)} prefetch={false}>
                      {text.signup}
                      <ArrowRight />
                    </Link>
                  </Button>
                  <ShareChallenge locale={locale} />
                </div>
              </div>
            )}
            {today.kind === "quiz" && (
              <Link href={localePath(locale, `/interview/${today.topic}/${today.item}/`)} prefetch={false} className="inline-flex min-h-6 items-center gap-1.5 self-start text-ui font-semibold text-primary hover:underline">
                <BookOpen className="size-4" />
                {text.readCard}
              </Link>
            )}
          </footer>
        )}
      </article>
      {status && <WeekLine locale={locale} week={status.week} className="flex-wrap" />}
    </div>
  );
}
