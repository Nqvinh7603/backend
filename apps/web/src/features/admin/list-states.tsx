"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Trạng thái chung của các bảng quản trị (polish-checklist.md, mục 3): khung chờ cùng nhịp dòng thật,
// lỗi có nút Thử lại, rỗng có lời nhắn. Không dùng vòng quay đơn độc.
const TEXT = { vi: { retry: "Thử lại", failed: "Chưa tải được dữ liệu." }, en: { retry: "Try again", failed: "Couldn't load the data." } };

export function TableSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div aria-busy="true" className={cn("border border-border bg-card", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-border px-5 py-3.5 last:border-b-0">
          <Skeleton className="size-8 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-20 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

export function LoadError({ locale, message, onRetry, className }: { locale: Locale; message?: string | null; onRetry?: () => void; className?: string }) {
  const text = TEXT[locale];
  return (
    <div role="alert" className={cn("flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive/10 px-4 py-3", className)}>
      <p className="text-ui text-destructive">
        {text.failed} {message}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw />
          {text.retry}
        </Button>
      )}
    </div>
  );
}
