"use client";

import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { StageStep } from "./types";

// Bước nào của lộ trình đã xong: bài học thì bấm "Xong", bài viết thì đọc hết hay bấm "Đã học", bài tập thì nộp đúng. Trước hydrate: chưa bước nào.
export function useStepDone(): (step: Pick<StageStep, "kind" | "slug">) => boolean {
  const store = useProgress();
  const isHydrated = useHydrated();
  return ({ kind, slug }) => {
    if (!isHydrated) return false;
    if (kind === "lesson") return store.lessons?.[slug] !== undefined;
    if (kind === "exercise") return store.solved?.[slug] !== undefined;
    return store.learned?.[slug] !== undefined || (store.reading[slug]?.percent ?? 0) >= 100;
  };
}
