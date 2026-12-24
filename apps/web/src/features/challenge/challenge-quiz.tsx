"use client";

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { loadQuizzes, optionOrder, type Quiz } from "@/features/interview/deck";
import { QuizText, WrongReason } from "@/features/interview/quiz-text";
import { questionCardId } from "@/features/progress/question-ids";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { ChallengeToday } from "./challenge";
import { challengeStrings } from "./strings";

const LETTERS = ["A", "B", "C", "D"];

// Câu trắc nghiệm của thử thách: lấy từ file trắc nghiệm công khai của chủ đề (chỉ câu free), một lần chọn là khoá,
// tô đúng / sai rồi hiện lời giải thích. Đã làm từ trước (result có, pick không): chỉ tô đáp án đúng.
// Cùng dáng lựa chọn với tab Trắc nghiệm (features/interview/quiz-screen.tsx).
export function ChallengeQuiz({ locale, today, result, onAnswer }: { locale: Locale; today: ChallengeToday; result: { correct: boolean } | null; onAnswer: (correct: boolean) => void }) {
  const text = challengeStrings(locale);
  const [quiz, setQuiz] = useState<Quiz | null | undefined>(undefined);
  const [pick, setPick] = useState<number | null>(null);

  useEffect(() => {
    if (!today.topic) return;
    let isCancelled = false;
    loadQuizzes(locale, today.topic).then((map) => !isCancelled && setQuiz(map[questionCardId(today.item)] ?? null));
    return () => {
      isCancelled = true;
    };
  }, [locale, today.topic, today.item]);

  if (!today.topic || quiz === null) return <p className="text-ui text-muted-foreground">{text.failed}</p>;
  if (quiz === undefined) return <p className="text-ui text-muted-foreground">{text.loading}</p>;

  const isLocked = pick !== null || result !== null;
  const isCorrect = pick !== null ? pick === quiz.answer : (result?.correct ?? false);

  return (
    <div>
      <h2 className="text-subhead text-pretty text-foreground">
        <QuizText text={quiz.question} />
      </h2>
      <div role="group" aria-label={text.options} className="mt-5 grid gap-2">
        {optionOrder(today.item).map((option, slot) => {
          const isAnswer = option === quiz.answer;
          const isPick = pick === option;
          return (
            <button
              key={option}
              type="button"
              disabled={isLocked}
              aria-pressed={isPick}
              onClick={() => {
                setPick(option);
                onAnswer(option === quiz.answer);
              }}
              className={cn(
                "flex w-full items-start gap-3 border px-4 py-3 text-left text-body transition-colors",
                !isLocked && "border-border-strong bg-card hover:border-primary hover:bg-primary/5",
                isLocked && isAnswer && "border-success bg-success-bg text-foreground",
                isLocked && isPick && !isAnswer && "border-destructive bg-destructive/10 text-foreground",
                isLocked && !isAnswer && !isPick && "border-border text-muted-foreground",
              )}
            >
              <span
                className={cn("flex size-6 shrink-0 items-center justify-center border text-meta font-semibold", isLocked && isAnswer ? "border-success bg-success text-white" : isPick ? "border-destructive bg-destructive text-white" : "border-border-strong text-muted-foreground")}
                aria-hidden
              >
                {isLocked && isAnswer ? <Check className="size-3.5" /> : isPick ? <X className="size-3.5" /> : LETTERS[slot]}
              </span>
              <span className="min-w-0 pt-0.5 wrap-anywhere">
                <QuizText text={quiz.options[option]} />
                {isLocked && <WrongReason quiz={quiz} option={option} />}
              </span>
            </button>
          );
        })}
      </div>
      {isLocked && (
        <div aria-live="polite" className="mt-5 border-t border-border pt-5">
          <p className={cn("text-ui font-semibold", isCorrect ? "text-success" : "text-destructive")}>{isCorrect ? text.correct : pick === null ? text.answerWas : text.wrong}</p>
          <p className="mt-1.5 text-body text-foreground">
            <QuizText text={quiz.why} />
          </p>
        </div>
      )}
    </div>
  );
}
