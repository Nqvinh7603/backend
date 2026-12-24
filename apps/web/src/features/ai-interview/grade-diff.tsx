import { DURATION, staggerDelay } from "@/lib/motion";
import { cn } from "@/lib/utils";

// Ý đã nói / ý còn thiếu của một lần chấm, vẽ như diff khi review code: dòng "+" nền xanh rất nhạt, dòng "−" nền đỏ rất nhạt.
// Dùng chung cho màn kết quả Phỏng vấn với AI chấm và phiếu chấm mẫu ở hero trang chủ, để hai chỗ trông như một.
// Dấu +/− chỉ là hình; trình đọc màn hình nghe nhãn ẩn ("Đã nói được: …").
// animate (màn kết quả AI chấm): dòng "+" hiện lần lượt (so le 40 ms), dòng "−" theo sau một nhịp. Phiếu mẫu ở hero không bật.
export function GradeDiff({ covered, missing, labels, className, animate }: { covered: string[]; missing: string[]; labels: { covered: string; missing: string }; className?: string; animate?: boolean }) {
  if (covered.length === 0 && missing.length === 0) return null;
  return (
    <div className={cn("grid gap-2", className)}>
      <p className="flex flex-wrap gap-x-4 text-meta text-muted-foreground" aria-hidden="true">
        <span>
          <span className="font-mono text-diff-add-fg">+</span> {labels.covered.toLowerCase()}
        </span>
        <span>
          <span className="font-mono text-diff-del-fg">−</span> {labels.missing.toLowerCase()}
        </span>
      </p>
      <ul className="grid overflow-clip rounded-2xl border border-border bg-card font-mono text-meta leading-5 text-foreground">
        {covered.map((item, index) => (
          <DiffLine key={`+${item}`} sign="+" label={labels.covered} text={item} delay={animate ? staggerDelay(index) : undefined} />
        ))}
        {missing.map((item, index) => (
          <DiffLine key={`-${item}`} sign="−" label={labels.missing} text={item} delay={animate ? staggerDelay(Math.min(covered.length, 8)) + DURATION.fast + staggerDelay(index) : undefined} />
        ))}
      </ul>
    </div>
  );
}

function DiffLine({ sign, label, text, delay }: { sign: "+" | "−"; label: string; text: string; delay?: number }) {
  const added = sign === "+";
  return (
    <li className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)] py-1 pr-3", added ? "bg-diff-add" : "bg-diff-del", delay !== undefined && "fade-up")} style={delay ? { animationDelay: `${delay}ms` } : undefined}>
      <span className={cn("text-center", added ? "text-diff-add-fg" : "text-diff-del-fg")} aria-hidden="true">
        {sign}
      </span>
      <span className="text-pretty">
        <span className="sr-only">{label}: </span>
        {text}
      </span>
    </li>
  );
}
