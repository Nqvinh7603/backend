"use client";

import { useTween } from "@/lib/use-tween";
import { cn } from "@/lib/utils";

// Số đếm lên. Chỗ đứng giữ bằng bản vô hình của giá trị cuối, nên chữ quanh nó không xê dịch khi số thêm chữ số (CLS 0).
// Trình đọc màn hình chỉ nghe giá trị cuối.
export function TweenNumber({ value, format = (n) => String(Math.round(n)), from, duration, delay, className }: { value: number; format?: (value: number) => string; from?: number; duration?: number; delay?: number; className?: string }) {
  const shown = useTween(value, { from, duration, delay });
  const final = format(value);
  return (
    <span className={cn("relative inline-block whitespace-nowrap tabular-nums", className)}>
      <span className="invisible" aria-hidden="true">
        {final}
      </span>
      <span className="absolute inset-0" aria-hidden="true">
        {format(shown)}
      </span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
