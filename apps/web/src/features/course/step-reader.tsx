"use client";

import { ArrowLeft, ArrowRight, ChevronDown, CircleCheck, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { coursePath } from "./gate";
import { stepOfHash, stepOfParam, type ChapterStep } from "./steps";
import { courseStrings } from "./strings";
import type { CourseOutline } from "./types";

// Đọc chương theo từng phần: mỗi lần hiện một mục, cuối mục có nút sang mục sau. Số phần nằm ở địa chỉ (?part=2):
// máy chủ vẽ đúng phần đó ngay từ đầu, tải lại và nút Quay lại vẫn đúng chỗ. Neo cũ (#muc) được đổi sang số phần. Mục khác vẫn có trong
// trang (hidden).
export function StepReader({ locale, course, chapter, steps, header, files, end }: { locale: Locale; course: CourseOutline; chapter: number; steps: ChapterStep[]; header: ReactNode; files: ReactNode; end: ReactNode }) {
  const t = courseStrings(locale).reader;
  const index = stepOfParam(useSearchParams().get("part"), steps.length);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  // Đổi phần thì về đầu phần mới; lần mở trang đầu tiên giữ nguyên đầu trang.
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    top.current?.scrollIntoView({ block: "start" });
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

  const isLast = index === steps.length - 1;
  const list = <StepList steps={steps} index={index} />;
  return (
    <article className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mx-auto grid max-w-[1140px] gap-12 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:gap-16">
        <div className="mx-auto w-full min-w-0 max-w-[70ch] xl:mx-0">
          {header}
          {index === 0 && files}
          {steps.length > 1 && (
            <details className="group mt-6 rounded-2xl border border-border bg-card xl:hidden">
              <summary className="flex h-12 cursor-pointer list-none items-center justify-between px-4 text-ui font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                {t.onThisPage}
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <nav aria-label={t.onThisPage} className="px-2 pb-3">
                {list}
              </nav>
            </details>
          )}
          <div ref={top} className="scroll-mt-20 pt-8">
            {steps.length > 1 && (
              <div className="mb-6 flex items-center gap-4">
                <p className="shrink-0 text-meta font-medium text-muted-foreground tabular-nums">{t.step(index + 1, steps.length)}</p>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                  <div className="h-1 origin-left rounded-full bg-primary" style={{ transform: `scaleX(${(index + 1) / steps.length})` }} />
                </div>
              </div>
            )}
            {steps.map((step, at) => (
              <div key={step.id || at} hidden={at !== index} className="prose" lang="vi" dangerouslySetInnerHTML={{ __html: step.html }} />
            ))}
          </div>
          {steps.length > 1 && (
            <nav aria-label={t.stepNav} className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
              {index > 0 ? (
                <Button asChild size="lg" variant="outline">
                  <a href={partHref(index - 1)} onClick={(event) => openPart(event, index - 1)}>
                    <ArrowLeft aria-hidden="true" />
                    {t.back}
                  </a>
                </Button>
              ) : (
                <span />
              )}
              {!isLast && (
                <Button asChild size="lg" className="max-w-full min-w-0">
                  <a href={partHref(index + 1)} onClick={(event) => openPart(event, index + 1)}>
                    <span className="truncate">
                      {t.forward}: {steps[index + 1].title}
                    </span>
                    <ArrowRight aria-hidden="true" />
                  </a>
                </Button>
              )}
            </nav>
          )}
          {isLast && end}
        </div>
        <aside className="hidden xl:block">
          <div className="scrollbar-clean sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col gap-10 overflow-y-auto pb-6">
            {steps.length > 1 && (
              <nav aria-label={t.onThisPage}>
                <p className="mb-3 text-label text-muted-foreground">{t.onThisPage}</p>
                {list}
              </nav>
            )}
            <ChapterList locale={locale} course={course} chapter={chapter} />
          </div>
        </aside>
      </div>
    </article>
  );
}

function StepList({ steps, index }: { steps: ChapterStep[]; index: number }) {
  return (
    <ol className="flex flex-col gap-0.5">
      {steps.map((step, at) => (
        <li key={step.id}>
          <a href={partHref(at)} onClick={(event) => openPart(event, at)} aria-current={at === index ? "step" : undefined} className={rowClass(at === index)}>
            <span className="w-5 shrink-0 text-right text-meta text-muted-foreground tabular-nums">{at + 1}</span>
            {/* Khoá ví đánh số sẵn trong đề mục ("2. Tên"): số đã ở cột trái. */}
            <span className="min-w-0 wrap-anywhere">{step.title.replace(/^\d+\.\s+/, "")}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

function ChapterList({ locale, course, chapter }: { locale: Locale; course: CourseOutline; chapter: number }) {
  const t = courseStrings(locale).reader;
  return (
    <nav aria-label={t.chapterList}>
      <p className="mb-3 text-label text-muted-foreground">{t.chapterList}</p>
      <ol className="flex flex-col gap-0.5" lang="vi">
        {course.chapters.map((item) => (
          <li key={item.number}>
            <Link href={localePath(locale, coursePath(course.slug, item.number))} prefetch={false} aria-current={item.number === chapter ? "page" : undefined} className={rowClass(item.number === chapter)}>
              <span className="w-5 shrink-0 text-right text-meta text-muted-foreground tabular-nums">{item.number}</span>
              <span className="min-w-0 flex-1 wrap-anywhere">{item.title}</span>
              {item.done ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> : !item.readable && <LockKeyhole className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const partHref = (index: number) => `?part=${index + 1}`;

// Các phần đã có sẵn trong trang nên chỉ đổi địa chỉ, không gọi máy chủ. Mở tab mới (Ctrl, Cmd, Shift) thì để trình duyệt lo.
function openPart(event: MouseEvent, index: number) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState(null, "", partHref(index));
}

const rowClass = (isCurrent: boolean) =>
  cn("flex gap-2.5 rounded-lg px-2 py-1.5 text-ui leading-snug transition-colors", isCurrent ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground");
