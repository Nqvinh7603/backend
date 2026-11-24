"use client";

import { Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { gradeCard } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { isLearned } from "./deck";

// "Đánh dấu đã học": đưa câu vào hộp Leitner đầu tiên (quay lại sau 1 ngày ở chế độ Ôn lại).
// Đã học thì nút thành nhãn; lịch ôn tiếp theo do Ôn lại quyết.
export function LearnButton({ id, labels }: { id: string; labels: { markLearned: string; learned: string } }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const isDone = isHydrated && isLearned(store.cards, id);
  if (isDone) {
    return (
      <span className="inline-flex h-10 items-center gap-1.5 text-[15px] font-medium text-success" role="status">
        <Check className="size-4" />
        {labels.learned}
      </span>
    );
  }
  return (
    <Button variant="outline" disabled={!isHydrated} onClick={() => gradeCard(id, true)}>
      <Circle />
      {labels.markLearned}
    </Button>
  );
}

// Tiến độ một bộ / một chủ đề: "3/11" theo các câu đã học trên máy này (hoặc tài khoản).
export function LearnedCount({ ids, className }: { ids: string[]; className?: string }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const learned = isHydrated ? ids.filter((id) => isLearned(store.cards, id)).length : 0;
  return (
    <span className={className}>
      {learned}/{ids.length}
    </span>
  );
}
