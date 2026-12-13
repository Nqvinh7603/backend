"use client";

import { ArrowRight, Check, Flame, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckDraw } from "@/components/ui/check-draw";
import { DURATION, prefersReducedMotion } from "@/lib/motion";
import { shouldShowPrompt } from "@/features/account/marketing";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { AnswerBody, useAnswer } from "@/features/interview/card-parts";
import { loadQuizzes, optionOrder, type QuestionCard, type QuestionLevel, type Quiz } from "@/features/interview/deck";
import { getProgress, gradeCard, streak } from "@/features/progress/store";
import { flushProgress, useProgressSync } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { nextStep, sessionLevel, stepPosition, type SessionStep } from "./session-plan";
import { reportFunnel } from "./funnel";
import { sessionStrings } from "./session-strings";

type Decks = Record<QuestionLevel, QuestionCard[]>;

// Level của bước chào mừng: ?level= (từ /welcome/) trước, không có thì hỏi /api/onboarding; lỗi hay chưa chọn: Junior.
function useWelcomeLevel() {
  const [level, setLevel] = useState<QuestionLevel | null>(() => {
    if (typeof window === "undefined") return null;
    const fromUrl = new URLSearchParams(window.location.search).get("level");
    return fromUrl ? sessionLevel(fromUrl) : null;
  });
  useEffect(() => {
    if (level) return;
    let isCancelled = false;
    api<{ level?: string | null }>("/onboarding")
      .then((state) => !isCancelled && setLevel(sessionLevel(state?.level)))
      .catch(() => !isCancelled && setLevel("junior"));
    return () => {
      isCancelled = true;
    };
  }, [level]);
  return level;
}

// Câu trắc nghiệm đầu tiên có sẵn trong 3 câu của buổi (JSON công khai theo chủ đề). Không câu nào có: bỏ bước trắc nghiệm.
function useSessionQuiz(locale: Locale, cards: QuestionCard[]) {
  const [quiz, setQuiz] = useState<{ card: QuestionCard; quiz: Quiz } | null | undefined>(undefined);
  const key = cards.map((card) => card.id).join(",");
  useEffect(() => {
    if (!cards.length) return;
    let isCancelled = false;
    Promise.all(cards.map((card) => loadQuizzes(locale, card.topic).then((map) => (map[card.id] ? { card, quiz: map[card.id] } : null)))).then((found) => {
      if (!isCancelled) setQuiz(found.find(Boolean) ?? null);
    });
    return () => {
      isCancelled = true;
    };
    // key thay cho mảng cards (mảng mới mỗi lần vẽ nhưng cùng nội dung).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, key]);
  return quiz;
}

// /welcome/session/: buổi học đầu sau đăng ký. 3 thẻ chốt (câu free, đúng level đã chọn, không thì Junior) → 1 câu trắc
// nghiệm → màn "Bạn vừa học 3 câu, mai ôn tiếp" kèm chuỗi ngày và ô "nhắc ôn qua email" (không tích sẵn, đồng ý qua
// PUT /api/me/marketing nguồn prompt, chỉ hiện khi API bảo được hỏi). Mỗi thẻ chấm bằng gradeCard (vào lịch Leitner, tính
// vào hôm nay) và đồng bộ lên /api/progress (user_progress) như mọi màn ôn khác. Bỏ qua được ở mọi bước.
// Phễu: activation_started / activation_completed (chi tiết = level).
export function FirstSession({ locale, decks }: { locale: Locale; decks: Decks }) {
  const text = sessionStrings(locale);
  useProgressSync();
  const level = useWelcomeLevel();
  const cards = useMemo(() => (level ? decks[level] : []), [decks, level]);
  const quiz = useSessionQuiz(locale, cards);
  const [step, setStep] = useState<SessionStep>({ kind: "card", index: 0 });
  const started = useRef(false);
  useEffect(() => {
    if (!level || started.current) return;
    started.current = true;
    reportFunnel("activation_started", level);
  }, [level]);

  const home = localePath(locale, "/");
  if (!level || !cards.length) return <div className="mx-auto h-96 w-full max-w-[44rem] animate-pulse border border-border bg-card" />;

  const hasQuiz = Boolean(quiz);
  const position = stepPosition(step, cards.length, hasQuiz);
  const advance = () => {
    const next = nextStep(step, cards.length, hasQuiz);
    if (next.kind === "done") {
      reportFunnel("activation_completed", level);
      void flushProgress();
    }
    setStep(next);
  };

  if (step.kind === "done") return <SessionDone locale={locale} count={cards.length} />;

  return (
    <div className="mx-auto w-full max-w-[44rem]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-meta font-semibold text-primary">{text.kicker}</p>
        <Link href={home} className="text-ui font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          {text.skip}
        </Link>
      </div>
      <h1 className="mt-2 text-title-sm text-foreground sm:text-title">{text.title}</h1>
      <p className="mt-2 text-lead text-muted-foreground">{text.lead}</p>
      <div className="mt-6 flex items-center gap-3">
        <div className="flex flex-1 gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={position.total} aria-valuenow={position.current} aria-label={text.step(position.current, position.total)}>
          {Array.from({ length: position.total }, (_, index) => (
            <span key={index} className={cn("h-1.5 flex-1", index < position.current ? "bg-primary" : "bg-border")} />
          ))}
        </div>
        <span className="text-meta text-muted-foreground tabular-nums">{text.step(position.current, position.total)}</span>
      </div>
      {step.kind === "card" ? (
        <KeyCard key={cards[step.index].id} locale={locale} card={cards[step.index]} label={text.cardLabel(step.index + 1, cards.length)} onGraded={advance} />
      ) : quiz ? (
        <QuizCard locale={locale} card={quiz.card} quiz={quiz.quiz} onDone={advance} />
      ) : null}
    </div>
  );
}

// Một thẻ chốt: tiêu đề, "Lật thẻ chốt", phần ngắn của đáp án, rồi hai nút chấm (vào lịch Leitner, tính vào hôm nay).
// Dùng ở buổi học đầu và bước 2 của bước làm quen (labels: "Nhớ rồi" / "Chưa").
export function KeyCard({ locale, card, label, onGraded, labels }: { locale: Locale; card: QuestionCard; label: string; onGraded: (remembered: boolean) => void; labels?: { remembered: string; forgot: string; hint?: string } }) {
  const text = sessionStrings(locale);
  const [isOpen, setOpen] = useState(false);
  const full = useAnswer(locale, card, false);
  // Chỉ thẻ chốt (phần ngắn): buổi đầu 3 phút, phần giải thích dài để dành cho trang câu hỏi.
  const answer = full && typeof full === "object" ? { ...full, details: "", tips: "" } : full;
  // "Nhớ rồi": dấu tích vẽ nét trong nút (320 ms) rồi mới sang thẻ kế; giảm chuyển động thì sang ngay.
  const [isGraded, setGraded] = useState(false);
  const grade = (remembered: boolean) => {
    if (isGraded) return;
    gradeCard(card.id, remembered);
    if (!remembered || prefersReducedMotion()) return onGraded(remembered);
    setGraded(true);
    window.setTimeout(() => onGraded(true), DURATION.slow);
  };
  return (
    <section aria-labelledby={`card-${card.id}`} className="mt-5 border border-border bg-card">
      <div className="p-5 sm:p-6">
        <p className="text-meta text-muted-foreground">{label}</p>
        <h2 id={`card-${card.id}`} className="mt-1 text-subhead text-foreground">
          {card.title}
        </h2>
        {!isOpen && <p className="mt-2 text-ui text-muted-foreground">{text.think}</p>}
      </div>
      {isOpen ? (
        <>
          <div className="border-t border-border p-5 sm:p-6">
            <AnswerBody locale={locale} answer={answer} loadingLabel={text.loading} emptyLabel={text.empty} limitLabel={text.limit} shortLabel={text.short} />
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
            <Button onClick={() => grade(true)} aria-disabled={isGraded || undefined}>
              {isGraded ? <CheckDraw /> : <Check />}
              {labels?.remembered ?? text.remembered}
            </Button>
            <Button variant="outline" onClick={() => grade(false)} aria-disabled={isGraded || undefined}>
              {labels?.forgot ?? text.forgot}
            </Button>
            <span className="text-meta text-muted-foreground">{labels?.hint ?? text.gradeHint}</span>
          </div>
        </>
      ) : (
        <div className="border-t border-border px-5 py-4 sm:px-6">
          <Button onClick={() => setOpen(true)} autoFocus>
            {text.reveal}
            <ArrowRight />
          </Button>
        </div>
      )}
    </section>
  );
}

function QuizCard({ locale, card, quiz, onDone }: { locale: Locale; card: QuestionCard; quiz: Quiz; onDone: () => void }) {
  const text = sessionStrings(locale);
  const [picked, setPicked] = useState<number | null>(null);
  const order = optionOrder(card.id);
  const isAnswered = picked !== null;
  return (
    <section aria-labelledby="session-quiz" className="mt-5 border border-border bg-card">
      <div className="p-5 sm:p-6">
        <p className="text-meta text-muted-foreground">
          {text.quizLabel} · {text.quizHint}
        </p>
        <h2 id="session-quiz" className="mt-1 text-subhead text-foreground">
          {quiz.question}
        </h2>
        <div role="radiogroup" aria-labelledby="session-quiz" className="mt-4 grid gap-2">
          {order.map((option) => {
            const isPicked = picked === option;
            const isRight = option === quiz.answer;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={isAnswered}
                onClick={() => setPicked(option)}
                className={cn(
                  "flex cursor-pointer items-start gap-3 border px-4 py-3 text-left text-ui text-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default",
                  !isAnswered && "border-border hover:bg-item-hover",
                  isAnswered && isRight && "border-success bg-success/10",
                  isAnswered && isPicked && !isRight && "border-destructive bg-destructive/10",
                  isAnswered && !isPicked && !isRight && "border-border opacity-70",
                )}
              >
                {isAnswered && isRight ? <CheckDraw className="mt-0.5 size-4 text-success" /> : isAnswered && isPicked ? <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" /> : <span className="mt-1 size-3 shrink-0 border border-border-strong" aria-hidden="true" />}
                <span>{quiz.options[option]}</span>
              </button>
            );
          })}
        </div>
        {isAnswered && (
          <p role="status" className="mt-4 text-ui text-foreground">
            <span className={cn("font-semibold", picked === quiz.answer ? "text-success" : "text-destructive")}>{picked === quiz.answer ? text.correct : text.wrong}</span> {quiz.why}
          </p>
        )}
      </div>
      {isAnswered && (
        <div className="border-t border-border px-5 py-4 sm:px-6">
          <Button onClick={onDone} autoFocus>
            {text.finish}
            <ArrowRight />
          </Button>
        </div>
      )}
    </section>
  );
}

function SessionDone({ locale, count }: { locale: Locale; count: number }) {
  const text = sessionStrings(locale);
  const { user, realUser } = useCurrentUser();
  // Đọc kho một lần lúc xong buổi (thẻ vừa chấm đã tính vào hôm nay).
  const [days] = useState(() => streak(getProgress()));
  const canAsk = Boolean(user && user.id === realUser?.id && shouldShowPrompt(realUser));
  const [wantsReminder, setWantsReminder] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const router = useRouter();

  async function leave(href: string) {
    if (canAsk && wantsReminder) {
      setBusy(true);
      try {
        await api("/me/marketing", { method: "PUT", body: { consent: true, source: "prompt" } });
        toast.success(text.reminderOn);
      } catch {
        toast.error(text.reminderFailed);
      }
    }
    router.push(href);
  }

  return (
    <section role="status" aria-labelledby="session-done" className="mx-auto w-full max-w-[44rem] border border-border bg-card">
      <div className="p-6 sm:p-8">
        <p className="flex items-center gap-2 text-ui font-semibold text-brand-accent">
          <Flame className="size-5" aria-hidden="true" />
          {days > 0 ? text.streak(days) : text.streakStart}
        </p>
        <h1 id="session-done" className="mt-3 text-title-sm text-foreground">
          {text.doneTitle(count)}
        </h1>
        <p className="mt-2 text-lead text-muted-foreground">{text.doneBody}</p>
        <p className="mt-2 flex items-center gap-1.5 text-meta text-success">
          <Check className="size-3.5" aria-hidden="true" />
          {text.saved}
        </p>
      </div>
      {canAsk && (
        <div className="border-t border-border px-6 py-4 sm:px-8">
          <label className="flex cursor-pointer items-start gap-3 text-ui text-foreground">
            <Checkbox checked={wantsReminder} onCheckedChange={(checked) => setWantsReminder(checked === true)} className="mt-0.5" />
            <span>
              {text.reminder}
              <span className="mt-0.5 block text-meta text-muted-foreground">{text.reminderHint}</span>
            </span>
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-3 border-t border-border px-6 py-4 sm:px-8">
        <Button disabled={isBusy} onClick={() => void leave(localePath(locale, "/"))}>
          {text.toHome}
          <ArrowRight />
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={() => void leave(localePath(locale, "/interview/review/"))}>
          {text.more}
        </Button>
      </div>
    </section>
  );
}
