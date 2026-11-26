import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Đầu trang dùng chung (thang SteelReed, 26/11/2026): nhãn nhỏ 12/600 màu nhấn (tuỳ chọn), tên trang (h1 duy nhất;
// `accent` là phần cuối tô màu nhấn) 26/34 ở điện thoại, 30/38 700 từ sm; trang hub (`isHub`: Bài viết, Phỏng vấn) lên 40/48 từ lg.
// Trang làm việc (Hôm nay, Lộ trình, Tiến độ, pháp lý…) không dùng cỡ hub. Câu mô tả 16/26 xám.
export function PageHeader({ title, accent, eyebrow, lead, isHub, children, className }: { title: string; accent?: string; eyebrow?: string; lead?: string; isHub?: boolean; children?: ReactNode; className?: string }) {
  return (
    <header className={cn("max-w-3xl", className)}>
      {eyebrow && <p className="mb-2 text-meta font-semibold text-primary">{eyebrow}</p>}
      <h1 className={cn("text-title-sm text-balance text-foreground sm:text-title", isHub && "lg:text-display")}>
        {title}
        {accent && <span className="text-primary"> {accent}</span>}
      </h1>
      {lead && <p className="mt-3 text-lead text-muted-foreground">{lead}</p>}
      {children}
    </header>
  );
}

// Khung nội dung của mọi trang trong app: lề đều, giới hạn bề ngang, ra giữa khi màn rộng hơn khung.
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <div className={cn("mx-auto max-w-[1180px]", className)}>{children}</div>
    </div>
  );
}
