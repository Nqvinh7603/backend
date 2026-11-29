import { ArrowRight, Database } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { getSqlExercises } from "./catalog";
import { sqlStrings } from "../strings";

// Lối vào Luyện SQL trên trang Bài tập (/project/): một khối kẻ tóc, tên, một câu, số bài, link. Catalog "Luyện code"
// (nhánh feat/exercises-v2) có thể thay khối này bằng SqlExerciseList.
export function SqlPracticeCard({ locale }: { locale: Locale }) {
  const text = sqlStrings(locale);
  const exercises = getSqlExercises(locale);
  return (
    <section className="mt-8 border border-border bg-card" aria-labelledby="sql-practice-card">
      <Link href={localePath(locale, "/practice/sql/")} className="group grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 p-4 transition-colors hover:bg-item-hover sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-center sm:p-5">
        <span className="flex size-10 items-center justify-center bg-primary-light text-primary" aria-hidden="true">
          <Database className="size-5" />
        </span>
        <span className="min-w-0">
          <span id="sql-practice-card" className="block text-item text-foreground group-hover:text-primary">
            {text.title}
          </span>
          <span className="mt-0.5 block text-desc text-muted-foreground">{text.sectionLead}</span>
          <span className="mt-1 block text-meta text-muted-foreground tabular-nums">{text.count(exercises.length, exercises.filter((item) => item.access === "free").length)}</span>
        </span>
        <span className="col-start-2 mt-3 inline-flex items-center gap-1 text-ui font-semibold text-primary sm:col-start-auto sm:mt-0">
          {text.open}
          <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
