"use client";

import { useEffect, useRef, useState } from "react";
import { DURATION, prefersReducedMotion, tweenNumber } from "./motion";

// Số đếm tới `target` (requestAnimationFrame, đường cong chung). Lần đầu đếm từ `from`; target đổi thì đếm tiếp từ giá trị
// đang hiện. Giảm chuyển động: nhảy thẳng tới đích ở khung kế tiếp.
export function useTween(target: number, { from = 0, duration = DURATION.slow * 2, delay = 0 }: { from?: number; duration?: number; delay?: number } = {}): number {
  const [value, setValue] = useState(from);
  const current = useRef(from);
  useEffect(() => {
    const isReduced = prefersReducedMotion();
    return tweenNumber({
      from: current.current,
      to: target,
      duration: isReduced ? 0 : duration,
      delay: isReduced ? 0 : delay,
      onUpdate: (next) => {
        current.current = next;
        setValue(next);
      },
    });
  }, [target, duration, delay]);
  return value;
}
