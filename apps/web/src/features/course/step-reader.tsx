"use client";

import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CircleCheck, Clock, ListTree } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { SqlTables } from "@/features/coderun/completion/sql";
import { setLabStep } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { ChapterHtml } from "./chapter-html";
import { CourseTree } from "./course-tree";
import { coursePath } from "./gate";
import { partHref, stepOfHash, stepOfParam, type ChapterStep } from "./steps";
import { courseStrings } from "./strings";
import { nextChapter, type CourseOutline } from "./types";

type Props = { locale: Locale; course: CourseOutline; chapter: number; steps: ChapterStep[]; sqlTables: SqlTables; header: ReactNode; shortHeader: ReactNode; files: ReactNode; end: ReactNode };

// Đọc chương theo từng bài: mỗi lần hiện một mục, cuối bài có nút sang bài sau. Số bài nằm ở địa chỉ (?part=2):
// máy chủ vẽ đúng bài đó ngay từ đầu, tải lại và nút Quay lại vẫn đúng chỗ. Neo cũ (#muc) được đổi sang số bài. Bài khác vẫn có trong
// trang (hidden).
export function StepReader({ locale, course, chapter, steps, sqlTables, header, shortHeader, files, end }: Props) {
  const t = courseStrings(locale).reader;
  const index = stepOfParam(useSearchParams().get("part"), steps.length);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(index);
  const [isTreeOpen, setTreeOpen] = useState(false);
  const { read, markRead } = useReadLessons(course, chapter, steps.length);

  // Đổi bài thì về đầu bài mới, trình đọc màn hình nghe tên bài; lần mở trang đầu tiên giữ nguyên đầu trang.
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    top.current?.scrollIntoView({ block: "start" });
    top.current?.querySelector<HTMLElement>("[data-lesson]:not([hidden]) h2")?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    const openAnchor = () => {
      const at = stepOfHash(steps, window.location.hash);
      if (at > 0) window.history.replaceState(null, "", partHref(at));
    };
    openAnchor();
    window.addEventListener("hashchange", openAnchor);
    return () => window.removeEventListener("hashchange", openAnchor);
  }, [steps]);

  // Các bài đã có sẵn trong trang nên chỉ đổi địa chỉ, không gọi máy chủ. Mở tab mới (Ctrl, Cmd, Shift) thì để trình duyệt lo.
  const open = (event: MouseEvent, at: number) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setTreeOpen(false);
    if (at !== index) window.history.pushState(null, "", partHref(at));
  };
  // Đi tiếp bằng nút "Tiếp" là đã học bài này; nhảy bằng cây bài thì không tính.
  const advance = (event: MouseEvent) => {
    markRead(index);
    open(event, index + 1);
  };

  const isLast = index === steps.length - 1;
  const tree = <CourseTree locale={locale} course={course} chapter={chapter} steps={steps} index={index} read={read} onOpen={open} />;
  return (
    <article className="@container px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-10 @min-[54rem]:grid-cols-[minmax(0,1fr)_17rem] @min-[72rem]:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[70ch] @min-[54rem]:mx-0">
          {index === 0 ? header : shortHeader}
          {index === 0 && files}
          <div ref={top} className="scroll-mt-16 pt-8">
            <div className="flex items-center gap-2">
              {steps.length > 1 && <p className="text-ui font-medium text-muted-foreground tabular-nums">{t.step(index + 1, steps.length)}</p>}
              <div className="ml-auto flex gap-2">
                <Sheet open={isTreeOpen} onOpenChange={setTreeOpen}>
                  <SheetTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="@min-[54rem]:hidden">
                      <ListTree aria-hidden="true" />
                      {t.openTree}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" aria-describedby={undefined} className="w-[min(22rem,88vw)]! gap-0 bg-background">
                    <SheetTitle className="sr-only">{t.tree}</SheetTitle>
                    <div className="min-h-0 flex-1 overflow-y-auto p-4">{tree}</div>
                  </SheetContent>
                </Sheet>
                <StepArrows locale={locale} course={course} chapter={chapter} steps={steps} index={index} onBack={(event) => open(event, index - 1)} onForward={advance} />
              </div>
            </div>
            {steps.length > 1 && (
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                <div className="h-1 origin-left rounded-full bg-primary" style={{ transform: `scaleX(${(index + 1) / steps.length})` }} />
              </div>
            )}
            {/* Mở đầu chương đứng trước tên bài đầu tiên. */}
            {steps[0].opening && (
              <div hidden={index !== 0} className="mt-6 mb-10">
                <ChapterHtml html={steps[0].opening} locale={locale} sqlTables={sqlTables} />
              </div>
            )}
            {steps.map((step, at) => (
              <section key={step.id || at} hidden={at !== index} data-lesson="" aria-labelledby={step.id || undefined}>
                {step.heading && <h2 id={step.id} tabIndex={-1} lang="vi" className="mt-6 text-heading text-balance text-foreground outline-none wrap-anywhere [&_code]:font-mono [&_code]:text-[0.9em]" dangerouslySetInnerHTML={{ __html: step.heading }} />}
                <p className="mt-2 mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-ui text-muted-foreground tabular-nums">
                  <span className="flex items-center gap-1.5">
                    <Clock className="size-4" aria-hidden="true" />
                    {t.readTime(step.minutes)}
                  </span>
                  {read.has(at) && (
                    <span className="flex items-center gap-1.5 text-success">
                      <CircleCheck className="size-4" aria-hidden="true" />
                      {t.read}
                    </span>
                  )}
                </p>
                <ChapterHtml html={step.html} locale={locale} sqlTables={sqlTables} />
              </section>
            ))}
          </div>
          {steps.length > 1 && (
            <nav aria-label={t.stepNav} className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
              {index > 0 ? (
                <Button asChild size="lg" variant="outline">
                  <a href={partHref(index - 1)} onClick={(event) => open(event, index - 1)}>
                    <ArrowLeft aria-hidden="true" />
                    {t.back}
                  </a>
                </Button>
              ) : (
                <span />
              )}
              {!isLast && (
                <Button asChild size="lg" className="max-w-full min-w-0">
                  <a href={partHref(index + 1)} onClick={advance}>
                    <span className="truncate">
                      {t.forward}: {steps[index + 1].title}
                    </span>
                    <ArrowRight aria-hidden="true" />
                  </a>
                </Button>
              )}
            </nav>
          )}
          {/* Bài cuối không có nút "Tiếp": đi sang chương sau từ đây cũng là đã học xong bài. */}
          {isLast && <div onClickCapture={(event) => (event.target as Element).closest("a") && markRead(index)}>{end}</div>}
        </div>
        <aside className="hidden @min-[54rem]:block">
          <TreeColumn index={index}>{tree}</TreeColumn>
        </aside>
      </div>
    </article>
  );
}

// Dấu đã học của từng bài nằm trong kho tiến độ: khách giữ trên máy, đăng nhập thì theo tài khoản. Chương đánh dấu xong là mọi bài đã học.
// Lưu theo thứ tự bài: chương thêm bài ở giữa thì dấu phía sau lệch một bài, chấp nhận được.
function useReadLessons(course: CourseOutline, chapter: number, total: number) {
  const key = `course:${course.slug}:${chapter}`;
  const isHydrated = useHydrated();
  const marks = useProgress().labs?.[key];
  const isChapterDone = !!course.chapters.find((item) => item.number === chapter)?.done;
  const read = useMemo<ReadonlySet<number>>(() => new Set(isChapterDone ? Array.from({ length: total }, (_, at) => at) : isHydrated ? marks : []), [isChapterDone, isHydrated, marks, total]);
  return { read, markRead: (at: number) => void (!marks?.includes(at) && setLabStep(key, at, true)) };
}

// Cột cây bài dính theo màn hình; bài đang đọc luôn nằm trong phần nhìn thấy của cột, trang không cuộn theo.
function TreeColumn({ index, children }: { index: number; children: ReactNode }) {
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = column.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!box || !row) return;
    const offset = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > box.clientHeight) box.scrollTop += offset - box.clientHeight / 3;
  }, [index]);
  return (
    <div ref={column} className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto [scrollbar-width:thin]">
      {children}
    </div>
  );
}

// Hai mũi tên ở đầu bài. Hết bài của chương thì sang chương trước hoặc chương sau.
function StepArrows({ locale, course, chapter, steps, index, onBack, onForward }: Pick<Props, "locale" | "course" | "chapter" | "steps"> & { index: number; onBack: (event: MouseEvent) => void; onForward: (event: MouseEvent) => void }) {
  const t = courseStrings(locale).reader;
  const previous = course.chapters.findLast((item) => item.number < chapter);
  const next = nextChapter(course.chapters, chapter);
  const chapterHref = (number: number) => localePath(locale, coursePath(course.slug, number));
  const arrow = (icon: ReactNode, label: string, link: ReactNode) =>
    link ? (
      <Button asChild variant="outline" size="icon-sm">
        {link}
      </Button>
    ) : (
      <Button type="button" variant="outline" size="icon-sm" disabled aria-label={label}>
        {icon}
      </Button>
    );
  const [left, right] = [<ChevronLeft key="left" aria-hidden="true" />, <ChevronRight key="right" aria-hidden="true" />];
  return (
    <>
      {arrow(
        left,
        t.back,
        index > 0 ? (
          <a href={partHref(index - 1)} onClick={onBack} aria-label={`${t.previousLesson}: ${steps[index - 1].title}`}>
            {left}
          </a>
        ) : (
          previous && (
            <Link href={chapterHref(previous.number)} prefetch={false} aria-label={`${t.chapter(previous.number)}: ${previous.title}`}>
              {left}
            </Link>
          )
        ),
      )}
      {arrow(
        right,
        t.nextLesson,
        index < steps.length - 1 ? (
          <a href={partHref(index + 1)} onClick={onForward} aria-label={`${t.nextLesson}: ${steps[index + 1].title}`}>
            {right}
          </a>
        ) : (
          next && (
            <Link href={chapterHref(next.number)} prefetch={false} aria-label={`${t.chapter(next.number)}: ${next.title}`}>
              {right}
            </Link>
          )
        ),
      )}
    </>
  );
}
