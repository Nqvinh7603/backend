import { Check } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { SqlSolvedMark } from "./sql-solved-mark";
import { SqlMeta } from "./sql-task";
import type { SqlExerciseSummary } from "./types";

// Danh sách bài SQL dạng dòng kẻ (DESIGN.md: danh sách không là card). Dùng ở /practice/sql/ và thả được vào catalog
// "Luyện code" (chỉ cần mảng bài từ getSqlExercises). Dấu đã làm đúng đọc từ kho tiến độ ở trình duyệt.
export function SqlExerciseList({ locale, exercises }: { locale: Locale; exercises: SqlExerciseSummary[] }) {
  return (
    <ol className="border-t border-border">
      {exercises.map((exercise, index) => (
        <li key={exercise.slug} className="border-b border-border">
          <Link href={localePath(locale, `/practice/sql/${exercise.slug}/`)} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_1.25rem] items-start gap-x-3 py-3.5 transition-colors hover:bg-item-hover sm:px-2">
            <span className="text-desc leading-6 text-muted-foreground tabular-nums">{String(index + 1).padStart(2, "0")}</span>
            <span className="min-w-0">
              <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">{exercise.title}</span>
              <SqlMeta locale={locale} exercise={exercise} className="mt-1" />
            </span>
            <SqlSolvedMark locale={locale} slug={exercise.slug} fallback={<Check className="invisible size-4" aria-hidden="true" />} />
          </Link>
        </li>
      ))}
    </ol>
  );
}
