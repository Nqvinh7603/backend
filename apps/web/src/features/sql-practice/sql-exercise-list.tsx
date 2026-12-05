"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { SearchInput } from "@/components/ui/search-input";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { ExerciseStatus } from "@/features/practice/filters";
import { ChipGroup, GroupHeader, LevelCards, StatusIcon, Toolbar } from "@/features/practice/list-ui";
import { groupItems, levelProgress, matchesSearch } from "@/features/practice/progress-groups";
import { practiceStrings } from "@/features/practice/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { getAttempts, progressKey } from "./attempts";
import { SqlMeta } from "./sql-task";
import { sqlStrings } from "./strings";
import type { Kind, SqlExerciseSummary } from "./types";

const KIND_ORDER: Kind[] = ["write", "fix"];

// Danh sách bài SQL (trên /project/?track=sql và /practice/sql/): thẻ tiến độ theo độ khó, ô tìm + chip trạng thái và
// loại bài, rồi hai nhóm Viết SQL / Sửa SQL của AI, mỗi nhóm có x/y đã làm đúng. Trạng thái đọc từ kho tiến độ
// (đã làm đúng) và số lần nộp sai trong trình duyệt này (đang làm). Bộ lọc chỉ sống trong trang (không vào URL).
export function SqlExerciseList({ locale, exercises }: { locale: Locale; exercises: SqlExerciseSummary[] }) {
  const text = sqlStrings(locale);
  const practice = practiceStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ExerciseStatus | "">("");
  const [kind, setKind] = useState<Kind | "">("");
  const [level, setLevel] = useState<SqlExerciseSummary["difficulty"] | "">("");

  const statusOf = useCallback(
    (slug: string): ExerciseStatus | undefined => {
      if (!isHydrated) return undefined;
      if (store.solved?.[progressKey(slug)]) return "done";
      return getAttempts(slug) > 0 ? "attempted" : "todo";
    },
    [isHydrated, store.solved],
  );
  const isDone = useCallback((item: SqlExerciseSummary) => statusOf(item.slug) === "done", [statusOf]);
  const numbers = useMemo(() => new Map(exercises.map((item, index) => [item.slug, index + 1])), [exercises]);
  const shown = exercises.filter((item) => matchesSearch(item.title, query) && (!kind || item.kind === kind) && (!level || item.difficulty === level) && (!status || !statusOf(item.slug) || statusOf(item.slug) === status));
  const levels = levelProgress(exercises, (item) => item.difficulty, isDone);
  const groups = groupItems(shown, (item) => item.kind, isDone, KIND_ORDER);
  const filtered = Boolean(query.trim() || status || kind || level);
  const clear = () => (setQuery(""), setStatus(""), setKind(""), setLevel(""));

  return (
    <div>
      <LevelCards label={practice.list.levels} levels={levels} names={text.difficulty} count={practice.list.count} filterLabel={practice.list.levelFilter} active={level} onPick={setLevel} />
      <div role="search" aria-label={practice.filters.label} className="mt-4">
        <Toolbar search={<SearchInput value={query} onValueChange={setQuery} onClear={() => setQuery("")} placeholder={practice.list.search} aria-label={practice.list.search} clearLabel={practice.list.searchClear} inputClassName="h-9 bg-card" />}>
          <ChipGroup
            label={text.statusLabel}
            value={status}
            onChange={setStatus}
            chips={[
              { value: "", label: text.filterAll },
              { value: "todo", label: text.filterTodo },
              { value: "attempted", label: practice.status.attempted },
              { value: "done", label: text.filterDone },
            ]}
          />
          <ChipGroup
            label={text.kindLabel}
            value={kind}
            onChange={setKind}
            chips={[
              { value: "", label: practice.filters.allKinds },
              { value: "write", label: text.write },
              { value: "fix", label: text.fix },
            ]}
          />
        </Toolbar>
      </div>
      <div className="mt-3 flex h-6 items-center justify-between gap-4">
        <p className="text-meta text-muted-foreground tabular-nums" aria-live="polite">
          {text.shown(shown.length, exercises.length)}
        </p>
        {filtered && (
          <button type="button" onClick={clear} className="inline-flex min-h-6 cursor-pointer items-center text-meta font-semibold text-primary underline-offset-4 hover:underline">
            {practice.clear}
          </button>
        )}
      </div>
      {groups.length ? (
        groups.map((group) => (
          <section key={group.key} className="mt-6" aria-labelledby={`sql-kind-${group.key}`}>
            <GroupHeader id={`sql-kind-${group.key}`} title={group.key === "fix" ? text.fix : text.write} tally={group} text={practice.list.group(group.done, group.total)} />
            <ol>
              {group.items.map((exercise) => {
                const state = statusOf(exercise.slug);
                return (
                  <li key={exercise.slug} className="border-b border-border">
                    <Link href={localePath(locale, `/practice/sql/${exercise.slug}/`)} prefetch={false} className="group grid grid-cols-[1.25rem_2rem_minmax(0,1fr)] items-start gap-x-3 py-3.5 transition-colors hover:bg-item-hover sm:px-2">
                      <StatusIcon status={state} label={state ? practice.status[state] : undefined} />
                      <span className="text-desc leading-6 text-muted-foreground tabular-nums">{String(numbers.get(exercise.slug)).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">{exercise.title}</span>
                        <SqlMeta locale={locale} exercise={exercise} className="mt-1" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      ) : (
        <p className="mt-2 border-y border-border py-4 text-ui text-muted-foreground">{text.empty}</p>
      )}
    </div>
  );
}
