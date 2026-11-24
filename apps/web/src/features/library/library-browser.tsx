"use client";

import { Search, SearchX, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { applyFilters, emptyFilters, hasActiveFilters, popularTags, readFilters, writeFilters, type LibraryFilters, type LibraryPost, type Sort } from "./filters";
import { libraryStrings } from "./strings";

const ALL = "all";

export type LibraryOptions = {
  areas: { value: string; label: string; count: number }[];
  levels: { value: string; label: string; count: number }[];
};

type Props = { locale: Locale; posts: LibraryPost[]; cards: Record<string, ReactNode>; options: LibraryOptions };

// Bộ lọc đọc và ghi query string. Đổi bộ lọc bằng history.replaceState: Next đồng bộ useSearchParams mà không tải lại trang tĩnh.
export function LibraryBrowser(props: Props) {
  const searchParams = useSearchParams();
  const filters = readFilters(searchParams);
  // Ô tìm kiếm giữ chữ riêng để gõ không bị giật; URL cập nhật theo từng phím.
  const [query, setQuery] = useState(filters.q);

  const update = (next: Partial<LibraryFilters>) => {
    const merged = { ...filters, q: query, ...next };
    if (next.q !== undefined) setQuery(next.q);
    window.history.replaceState(null, "", `${window.location.pathname}${writeFilters(merged)}`);
  };

  return <LibraryView {...props} filters={{ ...filters, q: query }} onChange={update} />;
}

// Phần hiển thị, dùng cả làm khung tĩnh (chưa có query string) trong lúc trình duyệt chưa chạy JS.
export function LibraryView({ locale, posts, cards, options, filters = emptyFilters, onChange }: Props & { filters?: LibraryFilters; onChange?: (next: Partial<LibraryFilters>) => void }) {
  const text = libraryStrings(locale);
  const shown = useMemo(() => applyFilters(posts, filters), [posts, filters]);
  const tags = useMemo(() => {
    const list = popularTags(posts);
    if (filters.tag && !list.some((item) => item.tag === filters.tag)) list.unshift({ tag: filters.tag, count: posts.filter((post) => post.tags.includes(filters.tag)).length });
    return list;
  }, [posts, filters.tag]);
  const isFiltered = hasActiveFilters(filters);
  const clear = () => onChange?.({ ...emptyFilters, sort: filters.sort });
  const pick = (key: "area" | "level" | "tag") => (value: string) => onChange?.({ [key]: value === ALL ? "" : value });

  return (
    <div className="mt-7">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative shrink-0 lg:min-w-64 lg:flex-1 xl:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={filters.q}
            readOnly={!onChange}
            onChange={(event) => onChange?.({ q: event.target.value })}
            placeholder={text.search}
            aria-label={text.searchLabel}
            className="pr-10 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {filters.q && onChange && (
            <button type="button" onClick={() => onChange({ q: "" })} aria-label={text.clear} className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
          <FilterSelect label={text.area} value={filters.area} allLabel={text.allAreas} onValueChange={pick("area")} items={options.areas} className="sm:w-52" />
          <FilterSelect label={text.level} value={filters.level} allLabel={text.allLevels} onValueChange={pick("level")} items={options.levels} className="sm:w-36" />
          <FilterSelect label={text.tag} value={filters.tag} allLabel={text.allTags} onValueChange={pick("tag")} items={tags.map(({ tag, count }) => ({ value: tag, label: `#${tag}`, count }))} className="sm:w-44" />
          <Select value={filters.sort} onValueChange={(value) => onChange?.({ sort: value as Sort })} disabled={!onChange}>
            <SelectTrigger className="w-full sm:w-40" aria-label={text.sort}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(text.sorts) as Sort[]).map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {text.sorts[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-6 flex min-h-8 items-center gap-3 border-b border-border pb-3">
        <p className="text-[14px] text-muted-foreground tabular-nums" aria-live="polite">
          {text.count(shown.length, posts.length)}
        </p>
        {isFiltered && (
          <Button variant="ghost" size="sm" onClick={clear} className="h-8 px-2 text-primary">
            <X className="size-4" />
            {text.clear}
          </Button>
        )}
      </div>

      {shown.length > 0 ? (
        <ul className="max-w-[60rem] divide-y divide-border">{shown.map((post) => <li key={post.slug}>{cards[post.slug]}</li>)}</ul>
      ) : (
        <div className="flex max-w-[60rem] flex-col items-start py-12">
          <SearchX className="size-6 text-muted-foreground" />
          <h2 className="mt-4 text-[17px] font-semibold text-foreground">{text.emptyTitle}</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">{text.emptyBody}</p>
          <Button variant="outline" onClick={clear} className="mt-5">
            {text.clear}
          </Button>
        </div>
      )}
    </div>
  );
}

type FilterSelectProps = { label: string; value: string; allLabel: string; items: { value: string; label: string; count: number }[]; onValueChange: (value: string) => void; className?: string };

function FilterSelect({ label, value, allLabel, items, onValueChange, className }: FilterSelectProps) {
  return (
    <Select value={value || ALL} onValueChange={onValueChange}>
      <SelectTrigger className={cn("w-full", className)} aria-label={label}>
        <SelectValue>{items.find((item) => item.value === value)?.label ?? allLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <span className="flex w-full items-center justify-between gap-4">
              {item.label}
              <span className="text-[13px] text-muted-foreground tabular-nums">{item.count}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
