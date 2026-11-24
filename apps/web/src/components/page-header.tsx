import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Đầu trang dùng chung: tên trang 28/36 (h1 duy nhất), một câu 15px nói trang để làm gì, chỗ cho nút hay số liệu.
export function PageHeader({ title, lead, children, className }: { title: string; lead?: string; children?: ReactNode; className?: string }) {
  return (
    <header className={cn("max-w-3xl", className)}>
      <h1 className="text-[28px] leading-9 font-bold tracking-[-0.02em] text-balance text-foreground">{title}</h1>
      {lead && <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{lead}</p>}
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
