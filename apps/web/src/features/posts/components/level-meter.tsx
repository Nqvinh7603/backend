import { cn } from "@/lib/utils";
import type { Level } from "@/features/posts/server/content";

const filled: Record<Level, number> = { junior: 1, mid: 2, senior: 3 };

// Cấp độ dạng ba vạch tăng dần (như cột sóng): đọc được cả khi không đọc chữ, không thêm một pill màu nữa vào card.
export function LevelMeter({ level, label, className }: { level: Level; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground", className)}>
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span key={index} className={cn("w-[3px] rounded-full", index < filled[level] ? "bg-primary" : "bg-border-strong")} style={{ height: 6 + index * 3 }} />
        ))}
      </span>
      {label}
    </span>
  );
}
