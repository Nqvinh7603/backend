"use client";

import { CircleCheck, Code2, Database } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { learnStrings } from "./strings";
import type { LessonPractice } from "./types";

// Bài có máy chấm của bài học, đứng ở cuối mục "Tự làm". Đã nộp đúng (kho tiến độ) thì nói rõ, nút thành nút phụ.
export function PracticeCard({ locale, practice }: { locale: Locale; practice: LessonPractice }) {
  const text = learnStrings(locale);
  const store = useProgress();
  const isSolved = useHydrated() && Boolean(store.solved?.[practice.kind === "sql" ? `sql:${practice.slug}` : practice.slug]);
  const Icon = isSolved ? CircleCheck : practice.kind === "sql" ? Database : Code2;
  return (
    <section aria-label={text.lesson.practice} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
        <Icon className={isSolved ? "size-5 text-success" : "size-5"} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="text-item text-foreground">{practice.title}</h3>
        <p className="text-desc text-muted-foreground">
          {isSolved ? text.lesson.practiceDone : practice.kind === "sql" ? text.lesson.practiceSql : text.lesson.practiceJava} {!isSolved && <span className="whitespace-nowrap tabular-nums">{text.path.minutes(practice.minutes)}.</span>}
        </p>
      </div>
      <Button asChild size="lg" variant={isSolved ? "outline" : "default"}>
        <Link href={practice.href} prefetch={false}>
          {isSolved ? text.lesson.practiceAgain : text.lesson.practiceOpen}
        </Link>
      </Button>
    </section>
  );
}
