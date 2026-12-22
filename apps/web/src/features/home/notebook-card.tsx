import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { todayCardStrings } from "./today-strings";

const COVERS: CoverId[] = ["java-core", "database", "spring", "system-design"];

// Sổ tay ở trang chủ thành viên (22/12/2026: người mua không tìm thấy sổ tay). Cả thẻ là một link; giá lấy từ danh mục, không có
// thì bỏ dòng giá.
export function NotebookCard({ locale, from, className }: { locale: Locale; from: string | null; className?: string }) {
  const text = todayCardStrings(locale).notebook;
  return (
    <Link href={localePath(locale, "/notebooks/")} prefetch={false} className={cn("group flex flex-col border border-border bg-card p-5 transition-colors hover:bg-item-hover", className)}>
      <span className="grid grid-cols-4 gap-2 max-[75rem]:max-w-64" aria-hidden="true">
        {COVERS.map((id) => (
          <span key={id} data-nb-book={id}>
            <NotebookCover id={id} className="h-auto w-full" />
          </span>
        ))}
      </span>
      <span className="mt-5 text-item text-foreground">{text.title}</span>
      <span className="mt-1 text-desc text-pretty text-muted-foreground">{text.line}</span>
      {from && <span className="mt-1 text-desc text-muted-foreground tabular-nums">{text.from(from)}</span>}
      <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-ui font-semibold text-primary">
        {text.open}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
