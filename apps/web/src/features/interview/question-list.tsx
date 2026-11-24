"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { FilterSelect, Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";

export type ListItem = { id: string; slug: string; title: string; level?: QuestionLevel; href: string };
type Labels = { search: string; filterAll: string; filterNew: string; level: string; list: string; empty: string; levels: Record<"all" | QuestionLevel, string> };

// Cột trái của trình đọc câu hỏi: tìm, lọc (tất cả / chưa học, cấp độ), tiến độ "3/11", danh sách đánh số.
// Màn hẹp: gập lại thành một dòng "Danh sách câu hỏi 3/11" ở đầu trang.
export function QuestionList({ items, current, labels }: { items: ListItem[]; current?: string; labels: Labels }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "new">("all");
  const [level, setLevel] = useState<"all" | QuestionLevel>("all");
  const learned = isHydrated ? items.filter((item) => isLearned(store.cards, item.id)).length : 0;
  const levels = useMemo(() => [...new Set(items.map((item) => item.level).filter(Boolean))] as QuestionLevel[], [items]);
  const needle = slugify(query);
  const visible = items
    .map((item, index) => ({ item, number: index + 1 }))
    .filter(({ item }) => (!needle || slugify(item.title).includes(needle)) && (status === "all" || !isLearned(store.cards, item.id)) && (level === "all" || item.level === level));

  const progress = (
    <div className="flex items-center gap-3">
      <div className="h-1 flex-1 bg-border" aria-hidden="true">
        <div className="h-full bg-primary transition-[width]" style={{ width: `${items.length ? (learned / items.length) * 100 : 0}%` }} />
      </div>
      <span className="text-[13px] text-muted-foreground tabular-nums">
        {learned}/{items.length}
      </span>
    </div>
  );

  const body = (
    <div className="flex min-h-0 flex-col">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.search} aria-label={labels.search} className="h-10 bg-card pl-9 text-[15px]" />
      </div>
      <div className="mt-3 flex gap-2">
        <Segmented
          label={labels.list}
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: labels.filterAll },
            { value: "new", label: labels.filterNew },
          ]}
          className="flex-1 [&>button]:flex-1"
        />
        {levels.length > 1 && (
          <FilterSelect
            label={labels.level}
            value={level}
            onChange={(value) => setLevel(value as typeof level)}
            options={(["all", ...levels] as const).map((value) => ({ value, label: labels.levels[value] }))}
            className="h-10 w-28 sm:w-28"
          />
        )}
      </div>
      <div className="mt-4">{progress}</div>
      <ol className="mt-3 border-t border-border lg:min-h-0 lg:overflow-y-auto">
        {visible.map(({ item, number }) => {
          const isCurrent = item.slug === current;
          const isDone = isHydrated && isLearned(store.cards, item.id);
          return (
            <li key={item.slug}>
              <Link
                href={item.href}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "grid grid-cols-[1.75rem_minmax(0,1fr)_1rem] items-start gap-x-1 border-b border-border py-2.5 pr-2 pl-2 text-[14px] leading-[22px] transition-colors",
                  isCurrent ? "bg-primary-light font-medium text-primary" : "text-foreground/85 hover:bg-item-hover hover:text-foreground",
                )}
              >
                <span className={cn("tabular-nums", isCurrent ? "text-primary" : "text-muted-foreground")}>{number}.</span>
                <span className="min-w-0 text-pretty">{item.title}</span>
                {isDone && <Check className="mt-1 size-3.5 text-success" aria-label="✓" />}
              </Link>
            </li>
          );
        })}
        {visible.length === 0 && <li className="py-4 text-[14px] text-muted-foreground">{labels.empty}</li>}
      </ol>
    </div>
  );

  return (
    <>
      <details className="group border-y border-border lg:hidden">
        <summary className="flex h-12 cursor-pointer list-none items-center gap-3 text-[15px] font-medium text-foreground [&::-webkit-details-marker]:hidden">
          <span className="flex-1">{labels.list}</span>
          <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
            {learned}/{items.length}
          </span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="pb-4">{body}</div>
      </details>
      <div className="hidden lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6.5rem)] lg:flex-col">{body}</div>
    </>
  );
}
