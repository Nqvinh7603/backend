"use client";

import { pickNextUp } from "@/features/practice/next-up";
import { ContinueBlock, Meter, RailBlock } from "@/features/practice/project-rail";
import { practiceStrings } from "@/features/practice/strings";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { progressKey } from "./attempts";
import { sqlStrings } from "./strings";
import type { Difficulty, SqlExerciseSummary } from "./types";

const LEVELS: Difficulty[] = ["easy", "medium", "hard"];

// Cột phải của /practice/sql/ (cùng khung với /project/): số bài đã làm đúng theo độ khó và thẻ "Tiếp tục".
export function SqlRail({ locale, exercises }: { locale: Locale; exercises: Pick<SqlExerciseSummary, "slug" | "title" | "difficulty">[] }) {
  const text = sqlStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const solved = (slug: string) => isHydrated && Boolean(store.solved?.[progressKey(slug)]);
  const done = exercises.filter((item) => solved(item.slug)).length;
  const next = pickNextUp({ java: [], labs: [], sql: exercises.map((item) => ({ slug: item.slug, title: item.title, solved: solved(item.slug) })) });
  return (
    <>
      <RailBlock title={practiceStrings(locale).rail.progress}>
        <div className="mt-3 grid gap-3">
          <Meter label={text.solved} done={done} total={exercises.length} value={`${done}/${exercises.length}`} />
          {LEVELS.map((level) => {
            const items = exercises.filter((item) => item.difficulty === level);
            const count = items.filter((item) => solved(item.slug)).length;
            return items.length ? <Meter key={level} label={text.difficulty[level]} done={count} total={items.length} value={`${count}/${items.length}`} /> : null;
          })}
        </div>
      </RailBlock>
      <ContinueBlock locale={locale} next={next} isHydrated={isHydrated} />
    </>
  );
}
