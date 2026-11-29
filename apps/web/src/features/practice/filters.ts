import { DIFFICULTIES, KINDS, type Difficulty, type ExerciseKind, type PracticeSummary } from "./types";

// Bộ lọc của Luyện code, nằm trong query string (?topic=&difficulty=&kind=&status=); "" = tất cả.
export const STATUSES = ["todo", "attempted", "done"] as const;
export type ExerciseStatus = (typeof STATUSES)[number];
export type PracticeFilters = { topic: string; difficulty: Difficulty | ""; kind: ExerciseKind | ""; status: ExerciseStatus | "" };
export const emptyFilters: PracticeFilters = { topic: "", difficulty: "", kind: "", status: "" };

type Params = { get(name: string): string | null };

const oneOf = <T extends string>(value: string | null, allowed: readonly T[]): T | "" => ((allowed as readonly string[]).includes(value ?? "") ? (value as T) : "");

export function readFilters(params: Params, topics: readonly string[]): PracticeFilters {
  return { topic: oneOf(params.get("topic"), topics), difficulty: oneOf(params.get("difficulty"), DIFFICULTIES), kind: oneOf(params.get("kind"), KINDS), status: oneOf(params.get("status"), STATUSES) };
}

// Trạng thái chỉ biết sau khi tải tiến độ: chưa có (`statusOf` trả undefined) thì bộ lọc trạng thái chưa áp.
export function applyFilters(items: PracticeSummary[], filters: PracticeFilters, statusOf: (slug: string) => ExerciseStatus | undefined) {
  return items.filter((item) => {
    if (filters.topic && item.topic !== filters.topic) return false;
    if (filters.difficulty && item.difficulty !== filters.difficulty) return false;
    if (filters.kind && item.kind !== filters.kind) return false;
    if (filters.status) {
      const status = statusOf(item.slug);
      if (status && status !== filters.status) return false;
    }
    return true;
  });
}

export const hasActiveFilters = (filters: PracticeFilters) => Boolean(filters.topic || filters.difficulty || filters.kind || filters.status);
