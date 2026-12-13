import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// Dấu tích tự vẽ nét (globals.css .check-draw, 320 ms). Cùng nét với icon Check của lucide; giảm chuyển động thì hiện sẵn.
export function CheckDraw({ className, delay = 0, label }: { className?: string; delay?: number; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("check-draw size-4 shrink-0", className)}
      style={{ animationDelay: `${delay}ms` } as CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d="M20 6 9 17l-5-5" pathLength={24} />
    </svg>
  );
}
