"use client";

import { Check, Flame } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { safeNext } from "@/features/access/gate";
import { MailNotice, useMailNotice } from "@/features/account/mail-notice";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";
import { getProgress, streak } from "@/features/progress/store";
import { flushProgress, useNow, useProgress, useProgressSync } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { KeyCard } from "./first-session";
import { reportFunnel } from "./funnel";
import { FIRST_LESSON_PATH } from "@/features/learn/types";
import { sessionLevel } from "./session-plan";
import { PLAN_SIZE, todayPlan } from "./today-plan-model";
import { rememberOnboarded, setOnboardedCookie, type WelcomeState } from "./use-welcome";
import { GOALS, isGoal, isLevel, LEVELS, type Goal, type Level } from "./welcome";
import { welcomeStrings } from "./welcome-strings";

type Decks = Record<QuestionLevel, QuestionCard[]>;
type Step = 1 | 2 | 3;
// "Mới bắt đầu" (27/12/2026): người chưa viết được code. API chỉ biết junior | middle | senior nên lưu junior + "chỉ học thêm",
// bỏ qua thẻ phỏng vấn và đưa thẳng tới bài đầu của lộ trình.
type Choice = "new" | Level;
const CHOICES: Choice[] = ["new", ...LEVELS];
const TOTAL = 3;

// Đích sau bước làm quen: ?next= (trang người mới định mở, giữ cả ?gift= / ?voucher=), không có thì Hôm nay.
function readNext() {
  if (typeof window === "undefined") return null;
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

// /welcome/: bước làm quen 60 giây BẮT BUỘC của tài khoản mới (09/12/2026; 68% người mới đăng ký xong không làm gì):
//   1  chọn level (Junior / Middle / Senior) + mục tiêu (phỏng vấn trong 2 tuần / 1–2 tháng / chỉ học thêm)
//   2  học MỘT thẻ chốt 30 giây ngay tại chỗ (câu free đúng level), "Nhớ rồi" / "Chưa" (vào lịch ôn như mọi thẻ)
//   3  "Hôm nay của bạn: 3 câu" + chuỗi ngày bắt đầu + dòng báo email nhắc ôn (tắt được ngay), rồi về ĐÚNG trang định mở (?next=)
// "Bỏ qua" nhỏ ở mọi bước, nhưng đường mặc định là đi hết. Xong hay bỏ qua: POST /api/welcome/done (onboarding_done), nhớ ở
// máy + cookie 1 ngày để proxy và OnboardingGate thôi chuyển hướng. Phễu: welcome_shown, welcome_level (API),
// first_card_learned (chi tiết remembered | again).
export function OnboardingFlow({ locale, decks }: { locale: Locale; decks: Decks }) {
  const text = welcomeStrings(locale);
  useProgressSync();
  const { user } = useCurrentUser();
  const notice = useMailNotice();
  const [step, setStep] = useState<Step>(1);
  const [level, setLevel] = useState<Level | null>(null);
  const [isNew, setNew] = useState(false);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [learnedId, setLearnedId] = useState<string | null>(null);
  const [isLeaving, setLeaving] = useState(false);
  const shown = useRef(false);
  const store = useProgress();

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    api<WelcomeState>("/welcome/shown", { method: "POST" })
      .then((state) => {
        if (isLevel(state?.level)) setLevel((current) => current ?? (state.level as Level));
        if (isGoal(state?.goal)) setGoal((current) => current ?? (state.goal as Goal));
      })
      .catch(() => undefined);
  }, []);

  const deck = useMemo(() => (level ? decks[sessionLevel(level)] : []), [decks, level]);
  // Thẻ của bước 2: câu đầu của level mà người này chưa học (đã có ở máy thì bỏ qua), chốt lại khi vào bước 2.
  const [cardId, setCardId] = useState<string | null>(null);
  const card = deck.find((item) => item.id === cardId) ?? null;
  const now = useNow();
  const plan = todayPlan(deck, store.cards, now, PLAN_SIZE);
  const done = plan.filter((item) => item.isDone).length;

  async function leave(skipped: boolean) {
    if (isLeaving) return;
    setLeaving(true);
    await Promise.race([api("/welcome/done", { method: "POST", body: { skipped } }).catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 2_500))]);
    if (user) rememberOnboarded(user.id);
    setOnboardedCookie();
    await Promise.race([flushProgress(), new Promise((resolve) => setTimeout(resolve, 1_500))]);
    window.location.assign(readNext() ?? localePath(locale, isNew && !skipped ? FIRST_LESSON_PATH : "/"));
  }

  function toLesson() {
    api("/welcome", { method: "POST", body: { level: "junior", goal: "learning" } }).catch(() => undefined);
    void leave(false);
  }

  function choose(item: Choice) {
    setNew(item === "new");
    setLevel(item === "new" ? null : item);
  }

  function toCard() {
    if (!level || !goal) return;
    api("/welcome", { method: "POST", body: { level, goal } }).catch(() => undefined);
    const cards = getProgress().cards ?? {};
    const first = deck.find((item) => !cards[item.id]) ?? deck[0];
    if (!first) return setStep(3);
    setCardId(first.id);
    setStep(2);
  }

  function graded(remembered: boolean) {
    if (card) setLearnedId(card.id);
    reportFunnel("first_card_learned", remembered ? "remembered" : "again");
    setStep(3);
  }

  const skip = (
    <button type="button" disabled={isLeaving} onClick={() => void leave(true)} className="cursor-pointer text-ui font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:cursor-default disabled:opacity-60">
      {text.skip}
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-[44rem]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
          <span>{text.kicker}</span>
          <span className="tabular-nums">{text.step(step, TOTAL)}</span>
        </p>
        {skip}
      </div>
      <div className="mt-3 flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step} aria-label={text.step(step, TOTAL)}>
        {Array.from({ length: TOTAL }, (_, index) => (
          <span key={index} className={cn("h-1.5 flex-1", index < step ? "bg-primary" : "bg-border")} />
        ))}
      </div>

      {step === 1 && (
        <section aria-labelledby="welcome-level" className="mt-6">
          <h1 id="welcome-level" className="text-title-sm text-foreground sm:text-title">
            {text.question}
          </h1>
          <p className="mt-2 text-lead text-muted-foreground">{text.lead}</p>
          <h2 className="mt-6 text-label text-muted-foreground">{text.levelLabel}</h2>
          <div role="radiogroup" aria-label={text.levelLabel} className="mt-2 grid gap-3 sm:grid-cols-2">
            {CHOICES.map((item) => {
              const copy = text.levels[item];
              const isActive = item === "new" ? isNew : item === level;
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => choose(item)}
                  className={cn("flex cursor-pointer flex-col items-start justify-start rounded-2xl border bg-card p-4 text-left transition-colors outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50", isActive ? "border-primary bg-primary/5" : "border-border")}
                >
                  <span className="flex w-full items-center justify-between gap-2 text-item text-foreground">
                    {copy.name}
                    {isActive && <Check className="size-4 text-primary" aria-hidden="true" />}
                  </span>
                  <span className="mt-1 block text-desc text-muted-foreground">{copy.body}</span>
                </button>
              );
            })}
          </div>
          {/* Người mới bắt đầu chưa cần mục tiêu phỏng vấn: ẩn mà giữ chỗ để nút không nhảy. */}
          <div className={cn(isNew && "invisible")}>
          <h2 className="mt-6 text-label text-muted-foreground">{text.goalLabel}</h2>
          <div role="radiogroup" aria-label={text.goalLabel} className="mt-2 grid overflow-clip rounded-2xl border border-border bg-card sm:grid-cols-3">
            {GOALS.map((item, index) => {
              const isActive = item === goal;
              return (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setGoal(item)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 px-4 py-3 text-left text-ui text-foreground transition-colors outline-none hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    index > 0 && "border-t border-border sm:border-t-0 sm:border-l",
                    isActive && "bg-primary/5 font-semibold",
                  )}
                >
                  <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full border", isActive ? "border-primary" : "border-border-strong")} aria-hidden="true">
                    {isActive && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  {text.goals[item]}
                </button>
              );
            })}
          </div>
          </div>
          <div className="mt-6">
            <Button size="lg" disabled={isLeaving || (!isNew && (!level || !goal))} onClick={isNew ? toLesson : toCard}>
              {isNew ? text.firstLesson : text.continue}
            </Button>
          </div>
        </section>
      )}

      {step === 2 && card && level && (
        <section aria-labelledby="welcome-card" className="mt-6">
          <h1 id="welcome-card" className="text-title-sm text-foreground sm:text-title">
            {text.cardTitle}
          </h1>
          <p className="mt-2 text-lead text-muted-foreground">{text.cardLead}</p>
          <KeyCard key={card.id} locale={locale} card={card} label={text.cardLabel(text.levels[level].name)} onGraded={graded} labels={{ remembered: text.remembered, forgot: text.forgot, hint: text.gradeHint }} />
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="welcome-plan" className="mt-6 overflow-clip rounded-2xl border border-border bg-card">
          <div className="p-5 sm:p-6">
            <p className="flex items-center gap-2 text-ui font-semibold text-brand-accent">
              <Flame className="size-5" aria-hidden="true" />
              {streak(store) > 1 ? text.streak(streak(store)) : text.streakStart}
            </p>
            <h1 id="welcome-plan" className="mt-3 text-title-sm text-foreground">
              {text.planTitle(PLAN_SIZE)}
            </h1>
            <p className="mt-2 text-lead text-muted-foreground tabular-nums">{text.planLead(done, PLAN_SIZE, notice.isOn)}</p>
          </div>
          <ol className="border-t border-border">
            {plan.map((item, index) => {
              const isDone = item.isDone || item.card.id === learnedId;
              return (
                <li key={item.card.id} className="flex items-center gap-4 border-b border-border px-5 py-3.5 last:border-b-0 sm:px-6">
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md text-meta font-semibold tabular-nums", isDone ? "bg-success/15 text-success" : "bg-primary-light text-primary")} aria-hidden="true">
                    {isDone ? <Check className="size-4" /> : index + 1}
                  </span>
                  <span className={cn("min-w-0 flex-1 text-ui", isDone ? "text-muted-foreground line-through" : "text-foreground")}>{item.card.title}</span>
                  <span className="shrink-0 text-meta text-muted-foreground">{isDone ? text.doneMark : text.minutes}</span>
                </li>
              );
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
            <Button size="lg" disabled={isLeaving} onClick={() => void leave(false)} autoFocus>
              {isLeaving ? text.saving : readNext() ? text.toNext : text.toToday}
            </Button>
          </div>
          <MailNotice locale={locale} notice={notice} className="border-t border-border px-5 py-4 sm:px-6" />
        </section>
      )}
    </div>
  );
}
