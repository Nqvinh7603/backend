"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import { useHydrated } from "@/features/progress/use-progress";
import type { QuestionCard, QuestionLevel } from "./deck";
import { practiceKey, type PracticeArea } from "./practice-deck";
import { placeNow, readEntries, settledMoves, toEntry, writeEntry, type Move, type PracticeStore, type QuizSaved } from "./practice-store";

type Input = { store: PracticeStore; questions: readonly QuestionCard[]; areas: PracticeArea[]; area: string; level: "all" | QuestionLevel; canOpen: (card: QuestionCard) => boolean; isUserLoading: boolean };

// Chỗ đang học của Lướt nhanh và Trắc nghiệm, mỗi bộ lọc một chỗ. Thao tác lúc /api/me chưa về đếm trên bộ câu miễn phí: chỉ nhớ trong
// trang, khi biết quyền thì quy đổi và lưu cho mọi bộ lọc đã chạm tới (practice-store.ts).
export function usePracticePlace({ store, questions, areas, area, level, canOpen, isUserLoading }: Input) {
  const [moves, setMoves] = useState<Record<string, Move>>({});
  // Chỉ đọc localStorage sau khi hydrate, để HTML server và trình duyệt khớp nhau.
  const isHydrated = useHydrated();
  const key = practiceKey(area, level);
  const move = moves[key];
  const place = useMemo(
    () => placeNow(store, isHydrated ? readEntries(store) : {}, { questions, areas, area, level, canOpen }, move, isUserLoading),
    [store, isHydrated, questions, areas, area, level, canOpen, move, isUserLoading],
  );

  const settle = useEffectEvent(() => {
    for (const [name, entry] of settledMoves(store, readEntries(store), { questions, areas, canOpen }, moves)) writeEntry(store, name, entry);
  });
  useEffect(() => {
    if (!isUserLoading) settle();
  }, [isUserLoading]);

  const save = useCallback(
    (next: QuizSaved, isRestart = false) => {
      setMoves((current) => ({ ...current, [key]: { area, level, place: next, isEarly: isUserLoading, isRestart: isRestart || Boolean(current[key]?.isRestart) } }));
      if (!isUserLoading) writeEntry(store, key, toEntry(store, next));
    },
    [store, key, area, level, isUserLoading],
  );
  return [place, save] as const;
}
