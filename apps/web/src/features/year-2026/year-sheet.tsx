import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Paper } from "./paper";
import { yearStrings } from "./strings";
import { commitDay, commitsOf, titleOf } from "./year";

// Tờ kết quả: danh hiệu, câu chốt, git log rút gọn mỗi việc một dòng. Dùng chung cho màn kết quả và trang được chia sẻ.
export function YearSheet({ locale, mask }: { locale: Locale; mask: number }) {
  const t = yearStrings(locale);
  const commits = commitsOf(mask);
  const title = t.titles[titleOf(mask)];
  return (
    <Paper>
      <div className="px-3 pt-5 pb-5 sm:px-6 sm:pt-6">
        <p className="font-mono text-meta text-muted-foreground">$ git show v2026</p>
        <h1 className="mt-2 text-title text-balance text-foreground sm:text-display">{title.name}</h1>
        <p className="mt-2 text-lead text-pretty text-muted-foreground">{title.line}</p>
      </div>
      <div className="border-t border-dashed border-border-strong rounded-none px-3 py-4 font-mono text-meta leading-5 sm:px-6 sm:py-5 sm:text-ui">
        {commits.length === 0 ? (
          <p className="text-destructive wrap-anywhere">{t.empty}</p>
        ) : (
          <ol aria-label={t.sheetLabel}>
            {commits.map((commit, order) => (
              <li key={commit.id} className="relative flex gap-2 py-0.5 sm:gap-3">
                <span aria-hidden className={cn("absolute left-[3px] w-0.5 bg-border-strong", order === 0 ? "top-3" : "top-0", order === commits.length - 1 ? "h-3" : "bottom-0")} />
                <span aria-hidden className="relative mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                <span className="shrink-0 text-muted-foreground">{commitDay(locale, commit)}</span>
                <span className="min-w-0 text-foreground wrap-anywhere">{t.items[commit.id].commit}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Paper>
  );
}
