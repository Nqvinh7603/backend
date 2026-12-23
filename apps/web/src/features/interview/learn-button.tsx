"use client";

import { Check, CircleCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { gradeCard } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { isLearned } from "./deck";
import "./answer.css";

// "Đánh dấu đã học" (nút chính ở thanh dưới của trình đọc): đưa câu vào hộp Leitner đầu tiên (quay lại sau 1 ngày ở Ôn lại).
// Đã học thì nút thành nhãn "Đã học ✓" cùng khổ (không nhảy bố cục). Không bỏ đánh dấu được: thẻ gộp với server theo lần trả lời
// sau cùng, xoá thẻ ở máy này sẽ bị bản trên server đưa lại; lịch ôn tiếp theo do Ôn lại quyết.
export function LearnButton({ id, labels }: { id: string; labels: { markLearned: string; learned: string } }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  // Vừa bấm ở đây thì nhãn nảy một nhịp và dấu tích tự vẽ; câu đã học từ trước thì đứng yên.
  const [freshId, setFreshId] = useState<string | null>(null);
  const isFresh = freshId === id;
  const isDone = isHydrated && isLearned(store.cards, id);
  if (isDone) {
    return (
      <span className="learned inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-ui font-semibold" data-fresh={isFresh || undefined} role="status">
        {labels.learned}
        {isFresh ? <CheckDraw delay={120} /> : <Check className="size-4" strokeWidth={2.5} aria-hidden="true" />}
      </span>
    );
  }
  return (
    <Button
      disabled={!isHydrated}
      onClick={() => {
        setFreshId(id);
        gradeCard(id, true);
      }}
    >
      <CircleCheck />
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
