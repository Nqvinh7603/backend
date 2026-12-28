import { Bot, LockKeyhole } from "lucide-react";
import { parseStatement, splitLimits } from "@/features/coderun/statement";
import { StatementView } from "@/features/coderun/statement-view";
import type { WorkspaceNav } from "@/features/coderun/workspace/workspace";
import { localePath, type Locale } from "@/lib/i18n";
import { DifficultyMeter } from "./difficulty-meter";
import { PracticeWorkspace } from "./practice-workspace";
import { practiceStrings } from "./strings";
import type { PracticeExercise } from "./types";

type Props = {
  locale: Locale;
  exercise: PracticeExercise;
  number: number;
  total: number;
  prev?: PracticeExercise;
  next?: PracticeExercise;
  topic: string;
  // Bài tập thuộc một bài học của Lộ trình: thanh trên dẫn về bài học (features/learn).
  lessonNav: WorkspaceNav | null;
  // Bài tập thuộc chặng 7 tới 12: thanh trên khi mở từ Lộ trình.
  roadmapNav?: WorkspaceNav;
};

// Trang một bài Luyện code: màn làm bài cao một màn hình (features/coderun/workspace). Phần đọc (tên, nhãn, đề, lời AI,
// mục Giới hạn) dựng sẵn lúc build; ví dụ, editor, gợi ý, lời giải và tiến độ đến từ API theo phiên thành viên.
export function PracticePage({ locale, exercise, number, total, prev, next, topic, lessonNav, roadmapNav }: Props) {
  const text = practiceStrings(locale);
  const href = (slug: string) => localePath(locale, `/practice/${slug}/`);
  const { main, limits } = splitLimits(parseStatement(exercise.statement));

  const statement = (
    <>
      <h1 className="text-subhead text-balance text-foreground sm:text-heading">{exercise.title}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <DifficultyMeter difficulty={exercise.difficulty} label={text.difficulty[exercise.difficulty]} className="text-meta" />
        <span className="inline-flex items-center gap-1.5 text-foreground">
          {exercise.kind === "fix-ai" && <Bot className="size-3.5" aria-hidden="true" />}
          {text.kind[exercise.kind]}
        </span>
        <span>{topic}</span>
        <span className="tabular-nums">{text.minutes(exercise.minutes)}</span>
        {exercise.access !== "free" && (
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            <LockKeyhole className="size-3.5" aria-hidden="true" />
            {exercise.access === "pro_only" ? text.proOnly : text.pro}
          </span>
        )}
      </p>
      {exercise.aiClaim && (
        <figure className="mt-4 rounded-xl bg-primary-light px-4 py-3">
          <figcaption className="flex items-center gap-1.5 text-label text-muted-foreground">
            <Bot className="size-3.5" aria-hidden="true" />
            {text.aiSays}
          </figcaption>
          <blockquote className="mt-1 text-desc text-foreground">“{exercise.aiClaim}”</blockquote>
        </figure>
      )}
      <StatementView blocks={main} className="mt-5 text-desc sm:text-lead" />
    </>
  );

  return (
    <PracticeWorkspace
      locale={locale}
      slug={exercise.slug}
      lab={exercise.lab}
      nav={lessonNav ?? {
        listHref: `${localePath(locale, "/project/")}#practice`,
        position: text.exerciseOf(number, total),
        prev: prev && { href: href(prev.slug), title: prev.title },
        next: next && { href: href(next.slug), title: next.title },
        roadmap: roadmapNav,
      }}
      statement={statement}
      limits={limits.length ? <StatementView blocks={limits} className="text-desc sm:text-lead" /> : null}
    />
  );
}
