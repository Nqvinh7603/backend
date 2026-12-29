"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { pathProgress } from "./path";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type StageInfo } from "./types";

// Trang chủ của thành viên: một hàng "Học tiếp" trên chồng thẻ ôn. Chưa học bài nào thì mời vào Lộ trình; học hết thì ẩn.
// Bản dựng sẵn là lời mời, cùng số dòng với lúc có tiến độ, nên không gì bị đẩy khi kho trên máy về.
export function NextLessonBar({ locale, stages }: { locale: Locale; stages: StageInfo[] }) {
  const strings = learnStrings(locale);
  const store = useProgress();
  const progress = pathProgress(stages, useHydrated() ? store.lessons : undefined);
  const next = progress.next;
  if (!next) return null;
  const hasStarted = progress.done > 0;
  return (
    <section aria-label={strings.path.nextTitle} className="mx-auto mt-4 flex w-full max-w-[104rem] px-4 sm:px-8">
      <div className="flex w-full flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-border bg-card px-5 py-4 shadow-card">
        <div className="min-w-0 flex-1 basis-64">
          <p className="truncate text-item text-foreground">{hasStarted ? `${strings.path.nextTitle}: ${next.lesson.title}` : strings.home.memberTitle}</p>
          <p className="truncate text-desc text-muted-foreground">{hasStarted ? `${strings.path.stage(next.stage.number)}: ${next.stage.title}. ${strings.path.done(progress.done, progress.total)}.` : strings.home.memberNote}</p>
        </div>
        {/* Nút tô đậm của trang là nút trên thẻ hôm nay, ngay bên dưới. */}
        <Button asChild variant="outline">
          <Link href={localePath(locale, hasStarted ? lessonPath(next.lesson.slug) : PATH_HOME)}>{hasStarted ? strings.path.nextTitle : strings.home.path}</Link>
        </Button>
      </div>
    </section>
  );
}
