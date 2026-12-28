import type { LessonInfo, LessonNeighbors, StageInfo } from "./types";

// Phần thuần của lộ trình "Học từ số 0": bài trước / sau, đã học bao nhiêu, bài kế tiếp. Tiến độ là Store.lessons (slug → lúc xong).
export type Lessons = Record<string, number> | undefined;

export function neighbors(stages: StageInfo[], slug: string): LessonNeighbors | null {
  const all = stages.flatMap((stage) => stage.lessons.map((lesson, index) => ({ stage, lesson, index })));
  const at = all.findIndex((item) => item.lesson.slug === slug);
  if (at === -1) return null;
  const { stage, index } = all[at];
  const next = all[at + 1];
  return { stage, index, prev: all[at - 1]?.lesson, next: next?.lesson, nextStage: next && next.stage.id !== stage.id ? next.stage : undefined };
}

export type PathProgress = {
  done: number;
  total: number;
  // Bài nên học tiếp: bài chưa học đầu tiên SAU bài xa nhất đã học (người biết Java vào thẳng chặng 4 không bị kéo về bài 1);
  // hết bài phía sau thì về bài còn sót đầu tiên. Học hết: undefined.
  next?: { lesson: LessonInfo; stage: StageInfo };
  byStage: Record<string, { done: number; total: number }>;
};

export function pathProgress(stages: StageInfo[], lessons: Lessons): PathProgress {
  const all = stages.flatMap((stage) => stage.lessons.map((lesson) => ({ stage, lesson })));
  const isDone = (slug: string) => lessons?.[slug] !== undefined;
  const furthest = all.findLastIndex((item) => isDone(item.lesson.slug));
  const next = all.find((item, index) => index > furthest && !isDone(item.lesson.slug)) ?? all.find((item) => !isDone(item.lesson.slug));
  const byStage = Object.fromEntries(stages.map((stage) => [stage.id, { done: stage.lessons.filter((lesson) => isDone(lesson.slug)).length, total: stage.lessons.length }]));
  return { done: all.filter((item) => isDone(item.lesson.slug)).length, total: all.length, next, byStage };
}

// Ba lối vào ở trang chủ và Lộ trình ("Bạn đang ở đâu?"): chưa biết gì, biết Java nhưng chưa làm được web, sắp đi phỏng vấn.
export const ENTRIES = [
  { key: "zero", stage: "java-co-ban" },
  { key: "java", stage: "sql-va-git" },
  { key: "interview", stage: "phong-van" },
] as const;
export type EntryKey = (typeof ENTRIES)[number]["key"];
