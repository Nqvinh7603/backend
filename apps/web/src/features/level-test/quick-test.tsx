"use client";

import { ArrowLeft, ArrowRight, Check, ChevronDown, Download, RotateCcw, Share2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useCurrentUser } from "@/features/auth/current-user";
import { isTypingTarget } from "@/features/interview/card-parts";
import { optionOrder, wrongReason } from "@/features/interview/deck";
import { QuizText } from "@/features/interview/quiz-text";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { useHydrated } from "@/features/progress/use-progress";
import { SHARE_REF } from "@/features/share/result-card";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { formatQuickResult, gradeQuick, parseSavedPicks, QUICK_TOTAL, quickImagePath, quickResultPath, SKIPPED, type QuickQuestion, type QuickResult } from "./quick";
import { reportQuick } from "./quick-events";
import { QuickResultSummary } from "./quick-result";
import { quickStrings } from "./quick-strings";
import { levelLabel, questionLevelLabel } from "./scoring";
import { levelTestStrings } from "./strings";

const STORAGE_KEY = "quick-level-test";
const LETTERS = ["A", "B", "C", "D"];
// Chạm là chọn và sang câu sau. Khoảng dừng để thấy lựa chọn, và để chạm đúp không rơi vào câu kế.
const ADVANCE_MS = 320;

function readSaved(ids: string[]) {
  try {
    return parseSavedPicks(sessionStorage.getItem(STORAGE_KEY), ids);
  } catch {
    return [];
  }
}

// Bài thử nhanh: mỗi màn một câu, một chạm một câu, không đồng hồ. Số câu đã trả lời cũng là câu đang hiện; đủ 8 thì hiện kết quả.
export function QuickTest({ locale, questions }: { locale: Locale; questions: QuickQuestion[] }) {
  const ids = useMemo(() => questions.map((question) => question.id), [questions]);
  // Chỉ đọc sessionStorage sau khi hydrate, để HTML server và trình duyệt khớp nhau.
  const isHydrated = useHydrated();
  const [current, setCurrent] = useState<number[] | null>(null);
  const picks = useMemo(() => current ?? (isHydrated ? readSaved(ids) : []), [current, ids, isHydrated]);

  const update = (next: number[]) => {
    setCurrent(next);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ids, picks: next }));
    } catch {
      // Trình duyệt chặn lưu trữ: chỉ mất bài khi tải lại trang.
    }
  };
  const answer = (pick: number) => {
    const next = [...picks, pick];
    update(next);
    reportQuick("quick_test_started");
    if (next.length === questions.length) reportQuick("quick_test_finished", gradeQuick(questions, next).level);
  };

  if (picks.length >= questions.length) return <Result locale={locale} questions={questions} picks={picks} onRestart={() => update([])} />;
  return <Question key={picks.length} locale={locale} question={questions[picks.length]} index={picks.length} total={questions.length} hasMoved={current !== null} onAnswer={answer} onBack={() => update(picks.slice(0, -1))} />;
}

function Question({ locale, question, index, total, hasMoved, onAnswer, onBack }: { locale: Locale; question: QuickQuestion; index: number; total: number; hasMoved: boolean; onAnswer: (pick: number) => void; onBack: () => void }) {
  const t = quickStrings(locale);
  const exam = levelTestStrings(locale);
  const [chosen, setChosen] = useState<number | null>(null);
  const order = useMemo(() => optionOrder(question.id), [question.id]);
  const topRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Sang câu mới: đưa tiêu điểm về câu hỏi (nút vừa bấm đã mất) và kéo về đầu nếu đang cuộn xuống.
  useEffect(() => {
    if (!hasMoved) return;
    headingRef.current?.focus({ preventScroll: true });
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView({ block: "start" });
  }, [hasMoved]);

  useEffect(() => {
    if (chosen === null) return;
    const timer = window.setTimeout(() => onAnswer(chosen), ADVANCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onAnswer đổi mỗi lần vẽ; chỉ hẹn giờ một lần cho mỗi lựa chọn
  }, [chosen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const slot = ["1", "2", "3", "4"].indexOf(event.key);
      if (slot === -1) return;
      event.preventDefault();
      setChosen((value) => value ?? order[slot]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order]);

  return (
    <div ref={topRef} className="scroll-mt-20">
      <p className="sr-only">{t.title}</p>
      <div className="flex items-center gap-4">
        <span className="shrink-0 text-ui font-semibold tabular-nums text-foreground">{exam.counter(index + 1, total)}</span>
        <Progress value={(index / total) * 100} aria-label={exam.counter(index + 1, total)} className="h-1.5" />
        <LevelMeter level={question.level} label={questionLevelLabel(question.level)} className="shrink-0 text-meta" />
      </div>
      <article className="mt-4 rounded-2xl border border-border bg-card p-4 sm:p-7">
        <h1 ref={headingRef} tabIndex={-1} className="text-item text-pretty text-foreground outline-none wrap-anywhere sm:text-subhead">
          <QuizText text={question.quiz.question} />
        </h1>
        <div role="group" aria-label={exam.options} className="mt-4 grid gap-2 sm:mt-6">
          {order.map((option, slot) => {
            const isChosen = chosen === option;
            return (
              <button
                key={option}
                type="button"
                disabled={chosen !== null}
                aria-pressed={isChosen}
                onClick={() => setChosen(option)}
                className={cn("flex w-full items-start gap-3 border px-3 py-3 text-left text-body transition-colors sm:px-4", isChosen ? "border-primary bg-primary/5 text-foreground" : "border-border-strong bg-card hover:border-primary hover:bg-primary/5")}
              >
                <span className={cn("flex size-6 shrink-0 items-center justify-center border text-meta font-semibold", isChosen ? "border-primary bg-primary text-primary-foreground" : "border-border-strong text-muted-foreground")} aria-hidden>
                  {LETTERS[slot]}
                </span>
                <span className="min-w-0 pt-0.5 wrap-anywhere">
                  <QuizText text={question.quiz.options[option]} />
                </span>
              </button>
            );
          })}
        </div>
      </article>
      <div className="mt-3 flex items-center justify-between gap-2">
        {/* Câu đầu không có gì để quay lại: nút vẫn chiếm chỗ để "Bỏ qua" không đổi vị trí. */}
        <Button type="button" variant="ghost" className={cn("text-muted-foreground", index === 0 && "invisible")} disabled={chosen !== null} onClick={onBack}>
          <ArrowLeft />
          {t.back}
        </Button>
        <Button type="button" variant="ghost" className="text-muted-foreground" disabled={chosen !== null} onClick={() => setChosen(SKIPPED)}>
          {t.skip}
          <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

function Result({ locale, questions, picks, onRestart }: { locale: Locale; questions: QuickQuestion[]; picks: number[]; onRestart: () => void }) {
  const t = quickStrings(locale);
  const full = levelTestStrings(locale);
  const { user } = useCurrentUser();
  const result = gradeQuick(questions, picks);
  const topRef = useRef<HTMLDivElement>(null);
  const home = localePath(locale, "/level-test/");
  const next = encodeURIComponent(home);
  const answered = questions.map((question, index) => ({ ...question, position: index + 1, pick: picks[index] }));
  const missed = answered.filter((item) => item.pick !== item.quiz.answer);
  const right = answered.filter((item) => item.pick === item.quiz.answer);

  useEffect(() => {
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div ref={topRef} className="scroll-mt-20 space-y-6">
      <section className="overflow-clip rounded-3xl border border-border bg-card p-5 sm:p-8">
        <QuickResultSummary locale={locale} result={result} />
        <p className="mt-5 max-w-prose text-body text-muted-foreground">
          {t.hint[result.level]} {t.limit}
        </p>
        <Button asChild size="lg" className="mt-5 max-sm:w-full">
          <Link href={user ? home : `${localePath(locale, "/signup/")}?next=${next}`}>
            {user ? t.member : t.signup}
            <ArrowRight />
          </Link>
        </Button>
        {!user && (
          <p className="mt-2 text-meta text-muted-foreground">
            {t.signupNote}{" "}
            <Link href={`${localePath(locale, "/login/")}?next=${next}`} className="font-semibold text-primary hover:underline">
              {full.guestLogin}
            </Link>
          </p>
        )}
        <ShareRow locale={locale} result={result} />
      </section>

      <section aria-labelledby="quick-missed" className="rounded-2xl border border-border bg-card p-5 sm:p-8">
        <h2 id="quick-missed" className="text-subhead text-foreground">
          {full.missedTitle}
        </h2>
        {missed.length === 0 ? (
          <p className="mt-3 text-body text-muted-foreground">{full.missedNone}</p>
        ) : (
          <ol className="mt-4 space-y-6">
            {missed.map((item) => (
              <li key={item.id} className="border-t border-border pt-5 first:border-t-0 first:pt-0">
                <p className="text-meta text-muted-foreground">
                  <span className="font-semibold tabular-nums text-foreground">#{item.position}</span> {full.areas[item.area]}
                </p>
                <p className="mt-1 text-body font-semibold text-foreground wrap-anywhere">
                  <QuizText text={item.quiz.question} />
                </p>
                <Explained locale={locale} item={item} />
              </li>
            ))}
          </ol>
        )}
        {right.length > 0 && (
          <>
            <h2 className="mt-8 border-t border-border pt-6 text-subhead text-foreground">{t.rightTitle}</h2>
            <ul className="mt-3 divide-y divide-border">
              {right.map((item) => (
                <li key={item.id}>
                  <details className="group">
                    <summary className="flex min-h-11 cursor-pointer list-none items-start gap-3 py-3 text-body text-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold tabular-nums">#{item.position}</span>
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        <QuizText text={item.quiz.question} />
                      </span>
                      <ChevronDown className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="pb-5">
                      <Explained locale={locale} item={item} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
        <Button type="button" variant="outline" className="mt-6" onClick={onRestart}>
          <RotateCcw />
          {t.again}
        </Button>
      </section>
    </div>
  );
}

// Bốn lựa chọn theo đúng thứ tự lúc làm, mỗi cái một dòng: đáp án đúng vì sao đúng, ba cái còn lại vì sao sai.
function Explained({ locale, item }: { locale: Locale; item: QuickQuestion & { pick: number } }) {
  const t = levelTestStrings(locale);
  const { quiz, pick } = item;
  return (
    <>
      {pick === SKIPPED && <p className="mt-2 text-meta text-muted-foreground">{t.skipped}</p>}
      <ol className="mt-3 grid gap-2">
        {optionOrder(item.id).map((option, slot) => {
          const isRight = option === quiz.answer;
          const isPicked = option === pick;
          const reason = isRight ? quiz.why : wrongReason(quiz, option);
          const tag = isRight ? t.rightPick : isPicked ? t.yourPick : null;
          return (
            <li key={option} className={cn("flex gap-3 border px-3 py-3 text-body sm:px-4", isRight ? "border-success" : isPicked ? "border-destructive" : "border-border")}>
              <span className={cn("shrink-0 font-semibold", isRight ? "text-success" : isPicked ? "text-destructive" : "text-muted-foreground")}>{LETTERS[slot]}</span>
              <span className="min-w-0 wrap-anywhere">
                {tag && <span className={cn("block text-meta font-semibold", isRight ? "text-success" : "text-destructive")}>{tag}</span>}
                <span className="block font-medium text-foreground">
                  <QuizText text={quiz.options[option]} />
                </span>
                {reason && (
                  <span className="mt-1 block text-desc text-muted-foreground">
                    <QuizText text={reason} />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className="mt-3 inline-block text-ui font-semibold text-primary hover:underline">
        {t.readCard}
      </Link>
    </>
  );
}

// Điện thoại mở bảng chia sẻ của máy ngay trong lần chạm; còn lại chép link. Link chỉ chứa cấp độ, điểm và hai mảng.
function ShareRow({ locale, result }: { locale: Locale; result: QuickResult }) {
  const t = quickStrings(locale);
  const { isCopied, copy } = useCopy();
  const url = absoluteUrl(`${quickResultPath(locale, result)}?ref=${SHARE_REF}`);

  const copyLink = () => void copy(url).then((isOk) => !isOk && toast.error(t.copyFailed));
  const share = () => {
    reportQuick("quick_test_shared");
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ text: t.shareText(levelLabel(result.level), result.score, QUICK_TOTAL), url }).catch((cause: unknown) => {
        // Người dùng tự đóng bảng chia sẻ thì thôi; trình duyệt không cho mở thì chép link.
        if (!(cause instanceof DOMException && cause.name === "AbortError")) copyLink();
      });
      return;
    }
    copyLink();
  };

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-5">
      <Button type="button" variant="outline" onClick={share}>
        {isCopied ? <Check /> : <Share2 />}
        <span aria-live="polite">{isCopied ? t.copied : t.share}</span>
      </Button>
      <Button asChild variant="ghost" className="text-muted-foreground">
        <a href={quickImagePath(locale, result)} download={`steelreed-${formatQuickResult(result)}.png`}>
          <Download />
          {t.image}
        </a>
      </Button>
    </div>
  );
}
