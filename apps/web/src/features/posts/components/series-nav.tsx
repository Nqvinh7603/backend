"use client";

import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { seriesNeighbors, type SeriesNav } from "../series";

// Điều hướng cụm bài, thay dòng "> Cụm bài …" viết tay (features/posts/series.ts).
// SeriesBar ở đầu bài: một dòng gập (cùng kiểu khối "Trong bài này"), mở ra là danh sách đánh số, bài đang đọc tô nền.
// SeriesPager ở cuối bài: bài trước / bài sau trong cụm.
const strings = {
  vi: { series: "Cụm bài", position: (n: number, total: number) => `Bài ${n}/${total}`, part: (n: number) => `Bài ${n}`, prev: "Bài trước trong cụm", next: "Bài sau trong cụm" },
  en: { series: "Series", position: (n: number, total: number) => `Part ${n}/${total}`, part: (n: number) => `Part ${n}`, prev: "Previous in series", next: "Next in series" },
} satisfies Record<Locale, unknown>;

export function SeriesBar({ locale, series, className }: { locale: Locale; series: SeriesNav; className?: string }) {
  const t = strings[locale];
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className={cn("border-y border-border", className)}>
      <CollapsibleTrigger className="group flex min-h-12 w-full cursor-pointer items-center gap-3 py-2 text-left text-ui">
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground">{t.series} </span>
          <span className="font-semibold text-foreground">{series.name}</span>
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{t.position(series.index + 1, series.entries.length)}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <nav aria-label={`${t.series} ${series.name}`} className="pb-3">
          <ol className="flex flex-col">
            {series.entries.map((entry, i) => {
              const number = <span className="w-6 shrink-0 tabular-nums text-muted-foreground">{i + 1}.</span>;
              return (
                <li key={entry.slug}>
                  {entry.isCurrent ? (
                    <span aria-current="page" className="flex gap-1 border-l-2 border-primary bg-muted py-2 pr-2 pl-2.5 text-nav font-medium text-foreground">
                      {number}
                      {entry.title}
                    </span>
                  ) : (
                    <Link href={localePath(locale, `/posts/${entry.slug}/`)} className="flex gap-1 border-l-2 border-transparent py-2 pr-2 pl-2.5 text-nav text-nav-foreground transition-colors hover:bg-item-hover hover:text-foreground">
                      {number}
                      {entry.title}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SeriesPager({ locale, series, className }: { locale: Locale; series: SeriesNav; className?: string }) {
  const t = strings[locale];
  const { prev, next } = seriesNeighbors(series);
  if (!prev && !next) return null;
  const cell = "group flex min-w-0 flex-col gap-1 py-5 transition-colors hover:bg-item-hover sm:px-4";
  return (
    <nav aria-label={`${t.series} ${series.name}`} className={cn("grid border-y border-border sm:grid-cols-2", className)}>
      {prev && (
        <Link href={localePath(locale, `/posts/${prev.slug}/`)} rel="prev" aria-label={`${t.prev}: ${prev.title}`} className={cell}>
          <span className="flex items-center gap-1.5 text-label text-muted-foreground">
            <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
            {t.part(prev.number)}
          </span>
          <span className="text-item text-foreground group-hover:text-primary">{prev.title}</span>
        </Link>
      )}
      {next && (
        <Link
          href={localePath(locale, `/posts/${next.slug}/`)}
          rel="next"
          aria-label={`${t.next}: ${next.title}`}
          className={cn(cell, "items-end text-right sm:col-start-2", prev && "border-t border-border sm:border-t-0 sm:border-l")}
        >
          <span className="flex items-center gap-1.5 text-label text-muted-foreground">
            {t.part(next.number)}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
          <span className="text-item text-foreground group-hover:text-primary">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}
