import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { proStrings } from "./strings";

// Nhãn "Phổ biến nhất": ô vuông nền màu nhấn như các ô trạng thái khác (DESIGN.md: không pill).
export function PopularBadge({ locale, className }: { locale: Locale; className?: string }) {
  return <span className={cn("inline-block bg-primary px-1.5 py-0.5 text-meta font-semibold whitespace-nowrap text-primary-foreground", className)}>{proStrings(locale).popular}</span>;
}

// Các dòng nhỏ dưới giá (≈ giá mỗi tháng, "Ôn cấp tốc…", "Trả một lần"), chữ phụ text-meta.
export function PlanNoteLines({ lines, className }: { lines: string[]; className?: string }) {
  if (!lines.length) return null;
  return (
    <span className={cn("block text-meta text-muted-foreground", className)}>
      {lines.map((line) => (
        <span key={line} className="mt-0.5 block">
          {line}
        </span>
      ))}
    </span>
  );
}
