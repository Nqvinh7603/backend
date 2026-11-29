import { cn } from "@/lib/utils";
import type { Difficulty } from "./types";

const filled: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

// Độ khó của bài luyện code: ba vạch tăng dần (cùng kiểu vạch cấp độ của bài viết) + chữ Dễ / Vừa / Khó.
export function DifficultyMeter({ difficulty, label, className }: { difficulty: Difficulty; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-meta text-muted-foreground", className)}>
      <span className="flex items-end gap-0.5" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span key={index} className={cn("w-[3px]", index < filled[difficulty] ? "bg-primary" : "bg-border-strong")} style={{ height: 6 + index * 3 }} />
        ))}
      </span>
      {label}
    </span>
  );
}
