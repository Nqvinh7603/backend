import { useRef, useState, type PointerEvent } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import type { Choice } from "./game";

const THRESHOLD = 88;

// Vuốt ngang trên thẻ PR (chỉ cảm ứng và bút; chuột để bôi chọn code). touch-action: pan-y nên cuộn dọc vẫn của trình duyệt.
// offset: thẻ đi theo ngón tay; giảm chuyển động thì thẻ đứng yên, vuốt vẫn ăn.
export function useSwipe(onChoose: (choice: Choice) => void, isActive: boolean) {
  const start = useRef<{ id: number; x: number } | null>(null);
  const [offset, setOffset] = useState(0);

  const end = () => {
    start.current = null;
    setOffset(0);
  };
  const handlers = {
    onPointerDown: (event: PointerEvent) => {
      if (!isActive || !event.isPrimary || event.pointerType === "mouse") return;
      start.current = { id: event.pointerId, x: event.clientX };
    },
    onPointerMove: (event: PointerEvent) => {
      if (start.current?.id !== event.pointerId || prefersReducedMotion()) return;
      setOffset(event.clientX - start.current.x);
    },
    onPointerUp: (event: PointerEvent) => {
      if (start.current?.id !== event.pointerId) return;
      const distance = event.clientX - start.current.x;
      end();
      if (Math.abs(distance) >= THRESHOLD) onChoose(distance > 0 ? "merge" : "block");
    },
    onPointerCancel: end,
  };
  const leaning: Choice | null = Math.abs(offset) < THRESHOLD ? null : offset > 0 ? "merge" : "block";
  return { offset, leaning, handlers };
}
