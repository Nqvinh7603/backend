"use client";

import { useCurrentUser } from "@/features/auth/current-user";
import { isQuestionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { checklistView } from "./onboarding";
import { useOnboarding } from "./use-onboarding";

// Trạng thái danh sách "Bắt đầu" đã gộp: bản của API + thẻ đã học trên máy này (bước a hiện xong ngay, trước khi đồng bộ).
export function useChecklist() {
  const { user } = useCurrentUser();
  const state = useOnboarding(user?.id);
  const store = useProgress();
  const isHydrated = useHydrated();
  const hasLearnedCard = isHydrated && Object.keys(store.cards ?? {}).some(isQuestionCardId);
  return checklistView(state, { hasLearnedCard });
}
