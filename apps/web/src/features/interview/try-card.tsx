"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { CheckDraw } from "@/components/ui/check-draw";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { gradeCard } from "@/features/progress/store";
import { localePath, type Locale } from "@/lib/i18n";
import { prefersReducedMotion } from "@/lib/motion";
import { optionOrder } from "./deck";
import { artOfGroup, coverOfGroup } from "./group-cover";
import { QuizText, WrongReason } from "./quiz-text";
import type { TryQuestion } from "./server/try-questions";
import { interviewStrings } from "./strings";
import { TopicArt } from "./topic-art";
import "@/features/notebook/notebook.css";
import "./hub.css";

const LETTERS = ["A", "B", "C", "D"];

// Thẻ lớn ở đầu trang Phỏng vấn (23/12/2026): một câu trắc nghiệm, trả lời được ngay, mỗi nhóm chủ đề một câu và một màu. Chọn là
// khoá: ô đúng đổi xanh và tự vẽ dấu tích, ô chọn sai đổi đỏ, hình của chủ đề nhảy lên khi đúng. Lời giải thích có chỗ sẵn.
// Kết quả lần đầu vào lịch Ôn lại như màn Trắc nghiệm (gradeCard); làm lại cả lượt thì không chấm lần nữa.
export function TryCard({ locale, questions }: { locale: Locale; questions: readonly TryQuestion[] }) {
  const strings = interviewStrings(locale);
  const text = strings.hub.tryCard;
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const graded = useRef(new Set<string>());
  const title = useRef<HTMLHeadingElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const isDone = index >= questions.length;
  const question = questions[Math.min(index, questions.length - 1)];
  const order = useMemo(() => optionOrder(question.id), [question.id]);
  const pick = picks[index];
  const isAnswered = pick !== undefined;
  const isRight = pick === question.quiz.answer;
  const right = questions.filter((item, at) => picks[at] === item.quiz.answer).length;
  const missed = questions.filter((item, at) => picks[at] !== undefined && picks[at] !== item.quiz.answer);

  const choose = (option: number) => {
    if (isAnswered) return;
    setPicks([...picks, option]);
    // Điện thoại: lời giải thích nằm dưới bốn lựa chọn, kéo vào màn hình (tự tức thì khi giảm chuyển động).
    requestAnimationFrame(() => foot.current?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" }));
    if (graded.current.has(question.id)) return;
    graded.current.add(question.id);
    gradeCard(question.id, option === question.quiz.answer);
  };
  // Sang câu mới: đưa tiêu điểm lên câu hỏi, để bàn phím và trình đọc màn hình đi tiếp từ đó.
  const go = (next: number) => {
    setIndex(next);
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
  };
  const restart = () => {
    setPicks([]);
    go(0);
  };

  return (
    <section aria-label={text.label} data-nb-book={isDone ? "java-core" : coverOfGroup(question.group)} className="try">
      <div className="try-steps" role="img" aria-label={strings.quiz.score(right, picks.length)}>
        {questions.map((item, at) => (
          <span key={item.id} data-state={picks[at] === undefined ? (at === index ? "now" : "later") : picks[at] === item.quiz.answer ? "right" : "wrong"} />
        ))}
      </div>
      {isDone ? (
        <div className="try-done">
          <h2 ref={title} tabIndex={-1} className="try-score">
            <span className="try-score-number">{right}</span>
            <span className="try-score-of">{text.outOf(questions.length)}</span>
            <span className="try-score-text">{text.done}</span>
          </h2>
          {missed.length > 0 ? (
            <div>
              <p className="text-ui font-semibold">{text.missed}</p>
              <ul className="try-missed">
                {missed.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} prefetch={false}>
                      <span className="try-missed-mark" data-nb-book={coverOfGroup(item.group)} aria-hidden="true" />
                      <span className="min-w-0">
                        <QuizText text={item.quiz.question} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-lead">{text.allRight}</p>
          )}
          <div className="try-actions">
            <Link href={localePath(locale, "/interview/quiz/")} prefetch={false} className="ps-action press">
              {text.more}
              <ArrowRight className="size-5" aria-hidden="true" />
            </Link>
            <button type="button" className="try-link" onClick={restart}>
              {text.again}
            </button>
          </div>
        </div>
      ) : (
        <div key={question.id} className="try-body">
          <TopicArt art={artOfGroup(question.group)} className={isAnswered && isRight ? "try-art try-art-right" : "try-art"} />
          <div className="try-place">
            <span className="font-semibold">{question.groupTitle}</span>
            <LevelMeter level={question.level} label={strings.levels[question.level]} />
          </div>
          <h2 ref={title} tabIndex={-1} className="try-question">
            <QuizText text={question.quiz.question} />
          </h2>
          <div role="group" aria-label={strings.quiz.options} className="try-options">
            {order.map((option, slot) => {
              const state = !isAnswered ? undefined : option === question.quiz.answer ? "right" : option === pick ? "wrong" : "rest";
              return (
                <button key={option} type="button" className="try-option press" data-state={state} aria-disabled={isAnswered} aria-pressed={option === pick} onClick={() => choose(option)}>
                  <span className="try-letter" aria-hidden="true">
                    {state === "right" ? <CheckDraw className="size-5" /> : state === "wrong" ? <X className="size-5" strokeWidth={2.5} /> : LETTERS[slot]}
                  </span>
                  <span className="min-w-0 wrap-anywhere">
                    <QuizText text={question.quiz.options[option]} />
                    {isAnswered && <WrongReason quiz={question.quiz} option={option} className="try-reason" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div ref={foot} className="try-foot" aria-live="polite">
            {isAnswered ? (
              <div className="try-why">
                <p className="min-w-0 flex-1 basis-72 text-ui text-pretty">
                  <strong className="mr-2 text-item font-semibold">{isRight ? strings.quiz.correct : strings.quiz.wrong}</strong>
                  <QuizText text={question.quiz.why} />{" "}
                  <Link href={question.href} prefetch={false} className="font-semibold whitespace-nowrap underline underline-offset-4">
                    {text.read}
                  </Link>
                </p>
                <button type="button" className="ps-action press" onClick={() => go(index + 1)}>
                  {index + 1 < questions.length ? text.next : text.finish}
                  <ArrowRight className="size-5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <p className="text-ui">{text.hint}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
