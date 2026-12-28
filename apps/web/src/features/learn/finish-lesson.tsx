"use client";

import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { setLessonDone } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type LessonNeighbors } from "./types";

// Cuối bài: đúng một nút chính. Bấm là đánh dấu xong rồi sang bài sau (link thật, nên mở được ở tab mới và chạy được khi JS chưa tải).
export function FinishLesson({ locale, slug, neighbors }: { locale: Locale; slug: string; neighbors: LessonNeighbors }) {
  const text = learnStrings(locale).lesson;
  const store = useProgress();
  const isDone = useHydrated() && store.lessons?.[slug] !== undefined;
  const { next, nextStage } = neighbors;
  return (
    <section data-lesson-finish="" className="mt-12 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
      <p className="text-ui text-muted-foreground">{!next ? learnStrings(locale).path.allDoneBody : nextStage ? text.nextStage(nextStage.number, nextStage.title) : text.nextLabel}</p>
      {next && <p className="mt-1 text-subhead text-foreground wrap-anywhere">{next.title}</p>}
      {next && <p className="mt-0.5 text-desc text-muted-foreground wrap-anywhere">{next.goal}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button asChild size="lg" variant="cta">
          <Link href={localePath(locale, next ? lessonPath(next.slug) : PATH_HOME)} onClick={() => setLessonDone(slug, true)}>
            {next ? text.finish : text.finishLast}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        {/* Chỗ của dòng này luôn có sẵn, tiến độ đọc từ máy về không đẩy gì. */}
        <p className="flex min-h-6 items-center gap-2 text-desc text-muted-foreground">
          {isDone && (
            <>
              <CircleCheck className="size-4 text-success" aria-hidden="true" />
              {text.finished}
              <button type="button" onClick={() => setLessonDone(slug, false)} className="cursor-pointer underline underline-offset-4 hover:text-foreground">
                {text.undo}
              </button>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
