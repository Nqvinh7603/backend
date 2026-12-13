"use client";

import { ArrowRight, Check, Flame } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TweenNumber } from "@/components/ui/tween-number";
import { useCurrentUser } from "@/features/auth/current-user";
import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import { streak } from "@/features/progress/store";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sessionLevel } from "./session-plan";
import { hasLittleProgress, PLAN_SIZE, todayPlan } from "./today-plan-model";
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
          <p className="mt-1 text-desc text-muted-foreground tabular-nums">{next ? copy.planLead(done, PLAN_SIZE) : text.allDoneLead}</p>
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
