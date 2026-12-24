import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { notebookStrings } from "@/features/notebook/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const COVERS: CoverId[] = ["java-core", "database", "spring", "system-design", "java-concurrency", "docker-devops", "automation-testing"];

const TEXT = {
  vi: { title: "Sổ tay", from: "Mỗi cuốn từ", open: "Mở sổ tay" },
  en: { title: "Notebook", from: "Each book from", open: "Open the notebooks" },
};

// Sổ tay ở trang giá (22/12/2026: người mua không tìm thấy). Sổ tay bán riêng, nên nói ngay tại đây là Pro không gồm nó. Giá từ
// danh mục; không có giá thì bỏ dòng đó.
export function NotebookBlock({ locale, from }: { locale: Locale; from: string | null }) {
  const text = TEXT[locale];
  const notebook = notebookStrings(locale);
  return (
    <section aria-labelledby="pro-notebooks" className="@container rounded-3xl border border-primary/15 bg-primary-light">
      <div className="grid gap-6 p-5 sm:p-8 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] @min-[52rem]:items-center @min-[52rem]:gap-10">
        <div className="min-w-0">
          <h2 id="pro-notebooks" className="text-heading text-foreground">{text.title}</h2>
          <p className="mt-1 max-w-prose text-lead text-pretty text-foreground">{notebook.lead}</p>
          <p className="mt-2 text-ui text-foreground">{notebook.lifetime}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg" className="press">
              <Link href={localePath(locale, "/notebooks/")} prefetch={false}>
                {text.open}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            {from && (
              <p className="text-ui text-muted-foreground tabular-nums">
                {text.from} <span className="font-semibold text-foreground">{from}</span>
              </p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 @min-[34rem]:grid-cols-7 @min-[34rem]:gap-3" aria-hidden="true">
          {COVERS.map((id, index) => (
            <span key={id} data-nb-book={id} className={cn(index > 3 && "@max-[34rem]:hidden")}>
              <NotebookCover id={id} className="h-auto w-full" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
