import { cn } from "@/lib/utils";

// Ý đã nói / ý còn thiếu của một lần chấm, vẽ như diff khi review code: dòng "+" nền xanh rất nhạt, dòng "−" nền đỏ rất nhạt.
// Dùng chung cho màn kết quả Phỏng vấn với AI chấm và phiếu chấm mẫu ở hero trang chủ, để hai chỗ trông như một.
// Dấu +/− chỉ là hình; trình đọc màn hình nghe nhãn ẩn ("Đã nói được: …").
export function GradeDiff({ covered, missing, labels, className }: { covered: string[]; missing: string[]; labels: { covered: string; missing: string }; className?: string }) {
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
      <ul className="grid border border-border bg-card font-mono text-meta leading-5 text-foreground">
        {covered.map((item) => (
          <DiffLine key={`+${item}`} sign="+" label={labels.covered} text={item} />
        ))}
        {missing.map((item) => (
          <DiffLine key={`-${item}`} sign="−" label={labels.missing} text={item} />
        ))}
      </ul>
    </div>
  );
}

function DiffLine({ sign, label, text }: { sign: "+" | "−"; label: string; text: string }) {
  const added = sign === "+";
  return (
    <li className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)] py-1 pr-3", added ? "bg-diff-add" : "bg-diff-del")}>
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
