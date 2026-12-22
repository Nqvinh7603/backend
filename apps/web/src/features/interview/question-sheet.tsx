import type { ReactNode } from "react";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { SystemLocator } from "@/features/system-map/locator";
import { TOPIC_PARTS } from "@/features/system-map/topology";
import { cn } from "@/lib/utils";
import type { QuestionLevel } from "./deck";

// Dòng vị trí của một câu: ký hiệu bản đồ + tên chủ đề + cấp độ. Cùng một dòng ở thẻ câu hỏi, đầu trang câu hỏi và ảnh chia sẻ.
export function QuestionPlace({ topic, level, children, className }: { topic: { id: string; title: string }; level: { id: QuestionLevel; label: string }; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-meta text-muted-foreground", className)}>
      <SystemLocator parts={TOPIC_PARTS[topic.id] ?? []} />
      <span className="font-medium text-foreground">{topic.title}</span>
      <LevelMeter level={level.id} label={level.label} />
      {children}
    </div>
  );
}

// Ba ý phải nói: ô vuông đánh số, kẻ tóc giữa các ý. `points` là HTML đã render từ Markdown của site (có thể có <code>).
export function KeyPoints({ points, className }: { points: readonly string[]; className?: string }) {
  return (
    <ol className={cn("divide-y divide-border border-y border-border", className)}>
      {points.map((point, index) => (
        <li key={index} className="flex gap-3 py-2.5 text-desc text-foreground">
          <span className="flex size-6 shrink-0 items-center justify-center border border-primary text-meta font-semibold text-primary tabular-nums">{index + 1}</span>
          <span className="key-point min-w-0 pt-px wrap-anywhere" dangerouslySetInnerHTML={{ __html: point }} />
        </li>
      ))}
    </ol>
  );
}
