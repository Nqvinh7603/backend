"use client";

import { ArrowRight, Check, Flame } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TweenNumber } from "@/components/ui/tween-number";
import { isMailOn } from "@/features/account/marketing";
import { useCurrentUser } from "@/features/auth/current-user";
import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import { streak } from "@/features/progress/store";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sessionLevel } from "./session-plan";
import { hasLittleProgress, PLAN_SIZE, TODAY_PLAN_KEY, todayPlan } from "./today-plan-model";
import { useWelcomeState } from "./use-welcome";
import { welcomeStrings } from "./welcome-strings";

const TEXT = {
  vi: { allDone: "Xong 3 câu hôm nay", allDoneLead: "Mai các câu này quay lại để ôn. Muốn học thêm thì mở Ôn lại.", next: "Học câu tiếp theo", review: "Ôn lại", levelNote: (level: string) => `Câu miễn phí cho ${level}` },
  en: { allDone: "Today's 3 questions are done", allDoneLead: "They come back tomorrow for review. Want more? Open Review.", next: "Study the next one", review: "Review", levelNote: (level: string) => `Free questions for ${level}` },
} as const;

// "Hôm nay của bạn: 3 câu" ở đầu Hôm nay (09/12/2026), chỉ cho thành viên còn ít tiến độ (dưới 10 câu đã học): ba câu free
// đúng level chọn ở bước làm quen (chưa chọn: Junior), câu đã học hôm nay được gạch, chuỗi ngày học nổi bật, một nút chính
// mở câu kế tiếp. Người đã học nhiều không thấy (bảng ba việc bên dưới đủ cho họ).
export function TodayPlan({ locale, decks }: { locale: Locale; decks: Record<QuestionLevel, QuestionCard[]> }) {
  const text = TEXT[locale];
  const copy = welcomeStrings(locale);
  const { user } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const little = isHydrated && hasLittleProgress(store.cards);
  const welcome = useWelcomeState(user && little ? user.id : undefined);
  // Nhớ "lần này có thẻ" cho lần mở sau: head script đặt html[data-today-plan] trước khi vẽ, chỗ giữ sẵn của Hôm nay
  // (HomeStart) vẽ thêm khung thẻ này, nên thẻ hiện ra không đẩy phần dưới xuống. Chỉ ghi khi đã biết chắc (đủ dữ liệu).
  const isKnown = Boolean(user) && isHydrated && (!little || welcome !== undefined);
  const isShown = Boolean(user) && little && welcome !== undefined;
  useEffect(() => {
    if (isKnown) rememberTodayPlan(isShown);
  }, [isKnown, isShown]);
  // Đang hỏi level đã chọn: giữ khung thẻ (chỉ hiện khi lần trước có thẻ), không để chỗ trống rồi chen vào.
  if (user && little && welcome === undefined) return <TodayPlanSkeleton />;
  if (!user || !little || welcome === undefined) return null;

  const level = sessionLevel(welcome?.level);
  const plan = todayPlan(decks[level], store.cards, now, PLAN_SIZE);
  if (!plan.length) return null;
  const done = plan.filter((item) => item.isDone).length;
  const next = plan.find((item) => !item.isDone);
  const days = streak(store, now);
  const levelName = level === "mid" ? "Middle" : level === "senior" ? "Senior" : "Junior";

  return (
    <section aria-labelledby="today-plan-title" className="mb-8 border border-primary bg-card">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5 sm:px-6">
        <div className="min-w-0">
          <p className="text-meta font-semibold text-primary">{text.levelNote(levelName)}</p>
          <h2 id="today-plan-title" className="mt-1 text-subhead text-foreground">
            {next ? copy.planTitle(PLAN_SIZE) : text.allDone}
          </h2>
          <p className="mt-1 text-desc text-muted-foreground tabular-nums">{next ? copy.planLead(done, PLAN_SIZE, isMailOn(user)) : text.allDoneLead}</p>
        </div>
        <p className="flex items-center gap-1.5 text-ui font-semibold text-brand-accent tabular-nums">
          <Flame className="size-5" aria-hidden="true" />
          {days > 0 ? <TweenNumber value={days} format={(value) => copy.streak(Math.max(1, Math.round(value)))} /> : copy.streakStart}
        </p>
      </header>
      <ol className="mt-4 border-t border-border">
        {plan.map((item, index) => (
          <li key={item.card.id} className="border-b border-border last:border-b-0">
            <Link href={item.card.href} prefetch={false} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-item-hover sm:px-6">
              <span className={cn("flex size-7 shrink-0 items-center justify-center text-meta font-semibold tabular-nums", item.isDone ? "bg-success/15 text-success" : "bg-primary-light text-primary")} aria-hidden="true">
                {item.isDone ? <Check className="size-4" /> : index + 1}
              </span>
              <span className={cn("min-w-0 flex-1 text-ui", item.isDone ? "text-muted-foreground line-through" : "text-foreground")}>{item.card.title}</span>
              <span className="shrink-0 text-meta text-muted-foreground">{item.isDone ? copy.doneMark : copy.minutes}</span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
        {next ? (
          <Button asChild>
            <Link href={next.card.href} prefetch={false}>
              {text.next}
              <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link href={localePath(locale, "/interview/review/")} prefetch={false}>
              {text.review}
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}


function rememberTodayPlan(isShown: boolean) {
  try {
    if (isShown) localStorage.setItem(TODAY_PLAN_KEY, "1");
    else localStorage.removeItem(TODAY_PLAN_KEY);
  } catch {
    // Không có localStorage (chế độ riêng tư): chỉ mất phần giữ chỗ, thẻ vẫn chạy.
  }
}

// Khung thẻ lúc chưa biết dữ liệu, cùng chiều cao với thẻ thật (ba dòng chữ ở đầu, ba câu, một nút). CSS chỉ hiện nó khi
// html[data-today-plan] (lần trước có thẻ), trong chỗ giữ sẵn của HomeStart.
export function TodayPlanSkeleton() {
  return (
    <section aria-hidden="true" className="today-plan-reserve mb-8 border border-primary bg-card">
      {/* flex-col: margin của các vạch không gộp nhau, nên cao đúng bằng ba dòng chữ của thẻ thật. */}
      <div className="flex flex-col items-start px-5 pt-5 sm:px-6">
        <Skeleton className="my-0.5 h-3 w-32" />
        <Skeleton className="mt-2 mb-1 h-5 w-56 max-w-full" />
        <Skeleton className="mt-[7px] mb-[3px] h-4 w-40" />
      </div>
      <ol className="mt-4 border-t border-border">
        {[0, 1, 2].map((index) => (
          <li key={index} className="flex items-center gap-4 border-b border-border px-5 py-3.5 last:border-b-0 sm:px-6">
            <span className="size-7 shrink-0 bg-primary-light" />
            <Skeleton className="my-0.5 h-4 flex-1" />
          </li>
        ))}
      </ol>
      <div className="border-t border-border px-5 py-4 sm:px-6">
        <Skeleton className="h-10 w-44" />
      </div>
    </section>
  );
}
