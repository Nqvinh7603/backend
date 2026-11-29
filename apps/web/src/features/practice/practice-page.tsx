import { ArrowLeft, ArrowRight, Bot, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { PracticeWorkbench } from "@/features/coderun/code-exercise";
import { StatementView } from "@/features/coderun/statement-view";
import { localePath, type Locale } from "@/lib/i18n";
import { DifficultyMeter } from "./difficulty-meter";
import { practiceStrings } from "./strings";
import type { PracticeExercise } from "./types";

type Props = { locale: Locale; exercise: PracticeExercise; number: number; total: number; prev?: PracticeExercise; next?: PracticeExercise; topic: string };

// Trang một bài Luyện code. Phần đọc (đầu trang, đề, lời AI) dựng sẵn lúc build; editor, ví dụ, gợi ý, lời giải và
// tiến độ đến từ API theo phiên của thành viên (PracticeWorkbench). Khung neo trái, rộng tới 88rem cho hai cột từ xl.
export function PracticePage({ locale, exercise, number, total, prev, next, topic }: Props) {
  const text = practiceStrings(locale);
  const href = (slug: string) => localePath(locale, `/practice/${slug}/`);
  const intro = (
    <>
      <section aria-label={text.statement}>
        <StatementView markdown={exercise.statement} />
      </section>
      {exercise.aiClaim && (
        <figure className="mt-6 border border-border bg-card">
          <figcaption className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2 text-label text-muted-foreground">
            <Bot className="size-4" aria-hidden="true" />
            {text.aiSays}
          </figcaption>
          <blockquote className="px-4 pt-3 text-lead text-foreground">“{exercise.aiClaim}”</blockquote>
          <p className="px-4 pt-2 pb-3 text-desc text-muted-foreground">{text.aiNote}</p>
        </figure>
      )}
    </>
  );

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <article className="max-w-[88rem]">
        <Link href={`${localePath(locale, "/project/")}#practice`} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {text.back}
        </Link>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-ui text-muted-foreground">
          <span className="tabular-nums">{text.exerciseOf(number, total)}</span>
          <span className="inline-flex items-center gap-1.5 text-foreground">
            {exercise.kind === "fix-ai" && <Bot className="size-4" aria-hidden="true" />}
            {text.kind[exercise.kind]}
          </span>
          <span>{topic}</span>
          <DifficultyMeter difficulty={exercise.difficulty} label={text.difficulty[exercise.difficulty]} className="text-ui" />
          <span className="tabular-nums">{text.minutes(exercise.minutes)}</span>
          {exercise.access === "pro" && (
            <span className="inline-flex items-center gap-1">
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              {text.pro}
            </span>
          )}
        </p>
        <h1 className="mt-1 max-w-[52rem] text-title-sm text-balance text-foreground sm:text-title">{exercise.title}</h1>
        {exercise.lab && (
          <Link href={localePath(locale, `/project/${exercise.lab}/`)} className="mt-2 inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {text.openLab}
            <ArrowRight className="size-4" />
          </Link>
        )}

        <PracticeWorkbench locale={locale} slug={exercise.slug} intro={intro} />

        <nav aria-label={text.back} className="mt-10 grid max-w-[52rem] grid-cols-2 border-y border-border">
          {prev ? (
            <Link href={href(prev.slug)} rel="prev" className="group flex flex-col gap-0.5 py-4 pr-4 transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                <ArrowLeft className="size-3.5" />
                {text.prev}
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={href(next.slug)} rel="next" className="group flex flex-col items-end gap-0.5 border-l border-border py-4 pl-4 text-right transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                {text.next}
                <ArrowRight className="size-3.5" />
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{next.title}</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </article>
    </div>
  );
}
