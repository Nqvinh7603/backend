"use client";

import { Database, Wrench } from "lucide-react";
import { useCallback, useState } from "react";
import { SearchInput } from "@/components/ui/search-input";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { ExerciseStatus } from "@/features/practice/filters";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { ActiveFilters, EmptyResult, ExerciseRow, FilterPopover, GroupHeader, ProgressSummary, ROWS, Toolbar } from "@/features/practice/list-ui";
import { groupItems, levelProgress, matchesSearch } from "@/features/practice/progress-groups";
import { practiceStrings } from "@/features/practice/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { getAttempts, progressKey } from "./attempts";
import { sqlStrings } from "./strings";
import type { Kind, SqlExerciseSummary } from "./types";

const KIND_ORDER: Kind[] = ["write", "fix"];
const LEVELS = ["easy", "medium", "hard"];

// Danh sách bài SQL (trên /project/?track=sql và /practice/sql/): cùng khuôn với danh sách Java (list-ui.tsx): ô tìm +
// Bộ lọc (trạng thái, loại bài), dòng tiến độ có ba nút độ khó, rồi hai nhóm Viết SQL / Sửa SQL của AI, x/y đã làm đúng. Trạng thái đọc từ kho tiến độ
// (đã làm đúng) và số lần nộp sai trong trình duyệt này (đang làm). Bộ lọc chỉ sống trong trang (không vào URL).
export function SqlExerciseList({ locale, exercises }: { locale: Locale; exercises: SqlExerciseSummary[] }) {
  const text = sqlStrings(locale);
  const practice = practiceStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const isPro = isProUser(useCurrentUser().user);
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
  const shown = exercises.filter((item) => matchesSearch(item.title, query) && (!kind || item.kind === kind) && (!level || item.difficulty === level) && (!status || !statusOf(item.slug) || statusOf(item.slug) === status));
  const levels = levelProgress(exercises, (item) => item.difficulty, isDone);
  // Trong nhóm: dễ → khó (cùng luật với danh sách Java), cùng độ khó thì theo thứ tự bài.
  const groups = groupItems([...shown].sort((a, b) => LEVELS.indexOf(a.difficulty) - LEVELS.indexOf(b.difficulty) || a.order - b.order), (item) => item.kind, isDone, KIND_ORDER);
  const filtered = Boolean(query.trim() || status || kind || level);
  const clear = () => (setQuery(""), setStatus(""), setKind(""), setLevel(""));
  const statusName = (value: ExerciseStatus) => (value === "todo" ? text.filterTodo : value === "done" ? text.filterDone : practice.status.attempted);
  const kindName = (value: Kind) => (value === "fix" ? text.fix : text.write);
  const chips = [
    ...(status ? [{ key: "status", label: statusName(status), onRemove: () => setStatus("") }] : []),
    ...(kind ? [{ key: "kind", label: kindName(kind), onRemove: () => setKind("") }] : []),
  ];

  return (
    <div className="@container">
      <div role="search" aria-label={practice.filters.label}>
        <Toolbar
          search={<SearchInput value={query} onValueChange={setQuery} onClear={() => setQuery("")} placeholder={practice.list.search} aria-label={practice.list.search} clearLabel={practice.list.searchClear} inputClassName="h-9 bg-card" />}
          filter={
            <FilterPopover
              labels={{ button: practice.filters.button, apply: practice.filters.apply, clear: practice.clear }}
              onApply={(values) => (setStatus(values.status as ExerciseStatus | ""), setKind(values.kind as Kind | ""))}
              groups={[
                { key: "status", label: text.statusLabel, value: status, options: [{ value: "", label: text.filterAll }, ...(["todo", "attempted", "done"] as const).map((value) => ({ value, label: statusName(value) }))] },
                { key: "kind", label: text.kindLabel, value: kind, options: [{ value: "", label: practice.filters.allKinds }, ...KIND_ORDER.map((value) => ({ value, label: kindName(value) }))] },
              ]}
            />
          }
        />
      </div>
      <div className="mt-3">
        <ProgressSummary state={isHydrated ? "ready" : "loading"} levels={levels} names={text.difficulty} active={level} onPick={setLevel} labels={{ done: practice.progress, total: practice.list.total, group: practice.list.levels, filter: practice.list.levelFilter }} />
        <ActiveFilters isActive={filtered} shown={text.shown(shown.length, exercises.length)} onClear={clear} clearLabel={practice.clear} chips={chips.map((chip) => ({ ...chip, removeLabel: practice.filters.remove(chip.label) }))} />
      </div>
      {groups.length ? (
        groups.map((group) => (
          <section key={group.key} className="mt-4" aria-labelledby={`sql-kind-${group.key}`}>
            <GroupHeader id={`sql-kind-${group.key}`} title={kindName(group.key as Kind)} tally={group} showProgress={isHydrated} text={isHydrated ? practice.list.group(group.done, group.total) : String(group.total)} />
            <ol className={ROWS}>
              {group.items.map((exercise) => {
                const state = statusOf(exercise.slug);
                return (
                  <ExerciseRow
                    key={exercise.slug}
                    href={localePath(locale, `/practice/sql/${exercise.slug}/`)}
                    title={exercise.title}
                    status={state}
                    statusLabel={state ? practice.status[state] : undefined}
                    loading={!isHydrated}
                    badge={!isPro && exercise.access !== "free" ? (exercise.access === "pro_only" ? text.proOnly : text.pro) : undefined}
                    kind={{ label: kindName(exercise.kind), icon: exercise.kind === "fix" ? <Wrench className="size-3.5" aria-hidden="true" /> : <Database className="size-3.5" aria-hidden="true" /> }}
                    difficulty={exercise.difficulty}
                    difficultyLabel={text.difficulty[exercise.difficulty]}
                    minutes={text.minutes(exercise.minutes)}
                  />
                );
              })}
            </ol>
          </section>
        ))
      ) : (
        <EmptyResult text={text.empty} />
      )}
    </div>
  );
}
