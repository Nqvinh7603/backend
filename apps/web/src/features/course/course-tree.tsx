"use client";

import { CircleCheck, LockKeyhole } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { Progress } from "@/components/ui/progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { coursePath } from "./gate";
import { partHref, type ChapterStep } from "./steps";
import { courseStrings } from "./strings";
import { doneCount, type CourseOutline } from "./types";

type Props = { locale: Locale; course: CourseOutline; chapter: number; steps: ChapterStep[]; index: number; read: ReadonlySet<number>; onOpen: (event: MouseEvent, index: number) => void };

// Cây của khoá: mọi chương, và các bài của chương đang đọc. Một cây thay cho hai danh sách "trong chương" và "trong khoá".
export function CourseTree({ locale, course, chapter, steps, index, read, onOpen }: Props) {
  const t = courseStrings(locale);
  const done = doneCount(course.chapters);
  return (
    <nav aria-label={t.reader.tree}>
      <div className="mb-3 grid gap-2 px-2">
        <p className="text-item text-foreground">{t.reader.tree}</p>
        {done > 0 && (
          <>
            <p className="text-meta text-muted-foreground tabular-nums">{`${done}/${course.chapters.length} ${t.stats.done}`}</p>
            <Progress value={(done / course.chapters.length) * 100} aria-label={t.stats.done} />
          </>
        )}
      </div>
      <ol className="grid gap-0.5" lang="vi">
        {course.chapters.map((item) => {
          const isOpen = item.number === chapter;
          return (
            <li key={item.number} className="min-w-0">
              <Link
                href={localePath(locale, coursePath(course.slug, item.number))}
                prefetch={false}
                aria-current={isOpen ? "true" : undefined}
                className={cn("grid grid-cols-[1.25rem_minmax(0,1fr)_1rem] gap-x-2 rounded-lg px-2 py-2 text-ui transition-colors hover:bg-item-hover", isOpen ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                <span className="text-right tabular-nums">{item.number}</span>
                <span className="wrap-anywhere">{item.title}</span>
                {item.done ? <CircleCheck className="mt-0.5 size-4 text-success" role="img" aria-label={t.chapters.done} /> : !item.readable && <LockKeyhole className="mt-0.5 size-4" role="img" aria-label={course.free ? t.chapters.lockedFree : t.chapters.locked} />}
              </Link>
              {isOpen && steps.length > 1 && (
                <ol className="mt-0.5 mb-2 ml-4.5 grid gap-0.5 border-l border-border pl-2">
                  {steps.map((step, at) => (
                    <li key={step.id} className="min-w-0">
                      <a
                        href={partHref(at)}
                        onClick={(event) => onOpen(event, at)}
                        aria-current={at === index ? "step" : undefined}
                        className={cn("grid grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-2 rounded-lg px-2 py-1.5 text-ui transition-colors", at === index ? "bg-primary-light font-semibold text-primary" : "text-foreground hover:bg-item-hover")}
                      >
                        {read.has(at) ? <CircleCheck className="mt-0.5 ml-auto size-4 text-success" role="img" aria-label={t.reader.read} /> : <span className={cn("text-right tabular-nums", at !== index && "text-muted-foreground")}>{at + 1}</span>}
                        {/* Khoá ví đánh số sẵn trong đề mục ("2. Tên"): số đã ở cột trái. */}
                        <span className="wrap-anywhere">{step.title.replace(/^\d+\.\s+/, "")}</span>
                        <span className={cn("text-meta leading-5 font-normal tabular-nums", at !== index && "text-muted-foreground")} lang={locale}>
                          {t.chapters.minutes(String(step.minutes))}
                        </span>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
