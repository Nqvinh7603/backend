"use client";

import { ArrowLeft, ArrowRight, Check, Clock, Loader2, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { isTypingTarget } from "@/features/interview/card-parts";
import { QuizText } from "@/features/interview/quiz-screen";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LevelTestResultView } from "./result-view";
import { answeredCount, finishBody, formatClock, secondsLeft, type Attempt, type TestQuestion } from "./scoring";
import { levelTestStrings } from "./strings";

// Bài Kiểm tra trình độ (09/12/2026): mở trang thì hỏi API lượt của trình duyệt này (cookie httpOnly sr_lt) để làm tiếp
// hoặc xem lại kết quả. Mỗi màn một câu, thanh tiến độ, đồng hồ mềm 15 phút (hết giờ vẫn làm tiếp), bỏ qua được.
// Lựa chọn giữ trong sessionStorage theo mã lượt (tải lại trang không mất), nộp một lần, API chấm.
// Người đã đăng nhập mà đang giữ lượt của khách (vừa đăng ký xong quay lại): tự nhận lượt đó để mở báo cáo đầy đủ.
type Phase = { kind: "loading" } | { kind: "intro"; error?: string } | { kind: "starting" } | { kind: "test"; attempt: Attempt; questions: TestQuestion[] } | { kind: "submitting"; attempt: Attempt; questions: TestQuestion[] } | { kind: "result"; attempt: Attempt };
type Saved = { index: number; picks: Record<string, number | null> };
const LETTERS = ["A", "B", "C", "D"];

function storageKey(id: string) {
  return `level-test:${id}`;
}

function readSaved(id: string): Saved {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(id)) ?? "{}");
    const index = Number(value?.index);
    return { index: Number.isInteger(index) && index >= 0 ? index : 0, picks: value?.picks && typeof value.picks === "object" ? value.picks : {} };
  } catch {
    return { index: 0, picks: {} };
  }
}

function writeSaved(id: string, saved: Saved) {
  try {
    sessionStorage.setItem(storageKey(id), JSON.stringify(saved));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất lựa chọn khi tải lại trang.
  }
}

async function loadQuestions(locale: Locale, attempt: Attempt): Promise<TestQuestion[]> {
  const response = await fetch(localePath(locale, `/level-test/items/${attempt.id}/`), { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(`items ${response.status}`);
  return (await response.json()) as TestQuestion[];
}

export function LevelTestScreen({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [claimFailed, setClaimFailed] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const open = useCallback(
    async (attempt: Attempt) => {
      if (attempt.result) {
        setPhase({ kind: "result", attempt });
        return;
      }
      setPhase({ kind: "test", attempt, questions: await loadQuestions(locale, attempt) });
    },
    [locale],
  );

  // Lượt hiện có của trình duyệt (hoặc lượt mới nhất của thành viên): chờ biết là ai để còn tự nhận lượt.
  useEffect(() => {
    if (isUserLoading) return;
    let isCancelled = false;
    api<Attempt>("/level-test/attempts/current")
      .then(async (attempt) => {
        if (!isCancelled) await open(attempt);
      })
      .catch(() => {
        if (!isCancelled) setPhase({ kind: "intro" });
      });
    return () => {
      isCancelled = true;
    };
  }, [isUserLoading, open]);

  // Vừa đăng ký / đăng nhập mà kết quả còn là của khách: nhận về tài khoản, báo cáo đầy đủ mở ngay.
  // Đang nhận = có phiên, kết quả còn nhận được và chưa thất bại (suy ra, không giữ state riêng); một lượt một lần gọi.
  const resultAttempt = phase.kind === "result" ? phase.attempt : null;
  const isClaiming = Boolean(user && resultAttempt?.result?.claimable && claimFailed !== resultAttempt.id);
  const claimedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!isClaiming || !resultAttempt || claimedFor.current === resultAttempt.id) return;
    claimedFor.current = resultAttempt.id;
    api<Attempt>("/level-test/attempts/current/claim", { method: "POST" })
      .then((attempt) => setPhase({ kind: "result", attempt }))
      .catch(() => setClaimFailed(resultAttempt.id));
  }, [isClaiming, resultAttempt]);

  const start = useCallback(async () => {
    setPhase({ kind: "starting" });
    try {
      const attempt = await api<Attempt>("/level-test/attempts", { method: "POST", body: { lang: locale } });
      await open(attempt);
      topRef.current?.scrollIntoView({ block: "start" });
    } catch (error) {
      setPhase({ kind: "intro", error: error instanceof ApiError && error.status === 429 ? t.rateLimited : t.error });
    }
  }, [locale, open, t]);

  const submit = useCallback(
    async (attempt: Attempt, questions: TestQuestion[], picks: Saved["picks"]) => {
      setPhase({ kind: "submitting", attempt, questions });
      const seconds = (Date.now() - Date.parse(attempt.startedAt)) / 1000;
      try {
        const done = await api<Attempt>("/level-test/attempts/current/finish", { method: "POST", body: finishBody(attempt.items, picks, seconds) });
        setPhase({ kind: "result", attempt: done });
        topRef.current?.scrollIntoView({ block: "start" });
      } catch {
        setPhase({ kind: "test", attempt, questions });
      }
    },
    [],
  );

  const sharedOnce = useRef(false);
  const markShared = useCallback(() => {
    if (sharedOnce.current) return;
    sharedOnce.current = true;
    void api("/level-test/attempts/current/share", { method: "POST" }).catch(() => undefined);
  }, []);

  return (
    <div ref={topRef} className="scroll-mt-24">
      {phase.kind === "loading" && <p className="mt-8 text-ui text-muted-foreground">{t.loading}</p>}
      {(phase.kind === "intro" || phase.kind === "starting") && <Intro locale={locale} isStarting={phase.kind === "starting"} error={phase.kind === "intro" ? phase.error : undefined} onStart={start} />}
      {(phase.kind === "test" || phase.kind === "submitting") && (
        <TestRunner key={phase.attempt.id} locale={locale} attempt={phase.attempt} questions={phase.questions} isSubmitting={phase.kind === "submitting"} onSubmit={(picks) => submit(phase.attempt, phase.questions, picks)} />
      )}
      {phase.kind === "result" && phase.attempt.result && <LevelTestResultView locale={locale} id={phase.attempt.id} result={phase.attempt.result} isClaiming={isClaiming} onShare={markShared} onRestart={start} />}
    </div>
  );
}

function Intro({ locale, isStarting, error, onStart }: { locale: Locale; isStarting: boolean; error?: string; onStart: () => void }) {
  const t = levelTestStrings(locale);
  return (
    <section className="mt-8 border border-border bg-card p-6 sm:p-8">
      <ul className="grid gap-3 sm:grid-cols-3">
        {t.facts.map((fact) => (
          <li key={fact} className="flex items-start gap-2 text-body text-foreground">
            <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
            {fact}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button size="lg" className="h-12 px-6 text-lead font-semibold" onClick={onStart} disabled={isStarting}>
          {isStarting ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          {isStarting ? t.starting : t.start}
        </Button>
        <p className="text-meta text-muted-foreground">{t.noSignup}</p>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-ui text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function TestRunner({ locale, attempt, questions, isSubmitting, onSubmit }: { locale: Locale; attempt: Attempt; questions: TestQuestion[]; isSubmitting: boolean; onSubmit: (picks: Saved["picks"]) => void }) {
  const t = levelTestStrings(locale);
  const [saved, setSaved] = useState<Saved>(() => readSaved(attempt.id));
  const total = questions.length;
  const index = Math.min(saved.index, Math.max(total - 1, 0));
  const question = questions[index];
  const isLast = index >= total - 1;
  const answered = answeredCount(saved.picks, questions);
  const left = useSecondsLeft(attempt.startedAt, attempt.minutes);

  const update = useCallback(
    (next: Saved) => {
      setSaved(next);
      writeSaved(attempt.id, next);
    },
    [attempt.id],
  );
  const go = useCallback((next: number) => update({ ...saved, index: Math.max(0, Math.min(next, total - 1)) }), [saved, total, update]);
  const choose = useCallback((option: number) => question && update({ ...saved, picks: { ...saved.picks, [question.slug]: option } }), [question, saved, update]);
  const advance = useCallback(() => (isLast ? onSubmit(saved.picks) : go(index + 1)), [go, index, isLast, onSubmit, saved.picks]);
  const skip = useCallback(() => {
    if (!question) return;
    const picks = { ...saved.picks, [question.slug]: null };
    if (isLast) {
      update({ ...saved, picks });
      onSubmit(picks);
    } else update({ index: index + 1, picks });
  }, [index, isLast, onSubmit, question, saved, update]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isSubmitting || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const slot = ["1", "2", "3", "4"].indexOf(event.key);
      if (slot !== -1) choose(slot);
      else if (event.key === "Enter" && typeof saved.picks[question?.slug ?? ""] === "number") advance();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, choose, isSubmitting, question, saved.picks]);

  if (!question) return <p className="mt-8 text-ui text-muted-foreground">{t.error}</p>;
  const pick = saved.picks[question.slug];

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="shrink-0 text-ui font-semibold tabular-nums text-foreground">{t.counter(index + 1, total)}</span>
        <Progress value={((index + 1) / Math.max(total, 1)) * 100} aria-label={t.counter(index + 1, total)} className="order-last h-1.5 w-full basis-full sm:order-none sm:w-auto sm:flex-1 sm:basis-auto" />
        <span className={cn("ml-auto flex shrink-0 items-center gap-1.5 text-ui tabular-nums sm:ml-0", left > 0 ? "text-muted-foreground" : "text-warning")} aria-live="off">
          <Clock className="size-4" aria-hidden />
          {left > 0 ? t.timeLeft(formatClock(left)) : t.overtime}
        </span>
      </div>

      <article key={question.slug} className="mt-5 border border-border bg-card p-5 sm:p-7">
        <LevelMeter level={question.level} label={question.level === "mid" ? "Mid" : question.level === "junior" ? "Junior" : "Senior"} />
        <h2 className="mt-3 text-subhead text-pretty text-foreground">
          <QuizText text={question.question} />
        </h2>
        <div role="radiogroup" aria-label={t.options} className="mt-5 grid gap-2">
          {question.options.map((option, slot) => {
            const isPick = pick === slot;
            return (
              <button
                key={slot}
                type="button"
                role="radio"
                aria-checked={isPick}
                disabled={isSubmitting}
                onClick={() => choose(slot)}
                className={cn("flex w-full items-start gap-3 border px-4 py-3 text-left text-body transition-colors", isPick ? "border-primary bg-primary/5 text-foreground" : "border-border-strong bg-card hover:border-primary hover:bg-primary/5")}
              >
                <span className={cn("flex size-6 shrink-0 items-center justify-center border text-meta font-semibold", isPick ? "border-primary bg-primary text-primary-foreground" : "border-border-strong text-muted-foreground")} aria-hidden>
                  {LETTERS[slot]}
                </span>
                <span className="min-w-0 pt-0.5">
                  <QuizText text={option} />
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button onClick={advance} disabled={isSubmitting || typeof pick !== "number"}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : isLast ? <Check /> : <ArrowRight />}
            {isSubmitting ? t.submitting : isLast ? t.submit : t.next}
          </Button>
          <Button variant="ghost" className="text-muted-foreground" onClick={skip} disabled={isSubmitting}>
            <SkipForward />
            {t.skip}
          </Button>
          {index > 0 && (
            <Button variant="ghost" className="text-muted-foreground sm:ml-auto" onClick={() => go(index - 1)} disabled={isSubmitting}>
              <ArrowLeft />
              {t.previous}
            </Button>
          )}
        </div>
      </article>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-meta text-muted-foreground">
        <span className="tabular-nums">{t.answered(answered, total)}</span>
        <span className="hidden lg:inline">{t.keys}</span>
        {!isLast && answered > 0 && (
          <button type="button" className="font-medium text-primary hover:underline disabled:opacity-50" onClick={() => onSubmit(saved.picks)} disabled={isSubmitting}>
            {t.submit}
          </button>
        )}
      </div>
    </div>
  );
}

// Giây còn lại, tính lại mỗi giây theo giờ bắt đầu của API (tải lại trang không đặt lại đồng hồ).
function useSecondsLeft(startedAt: string, minutes: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return secondsLeft(startedAt, minutes, now);
}
