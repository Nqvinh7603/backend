"use client";

import { ChevronLeft, ChevronRight, Search, SearchX, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { applyFilters, emptyFilters, hasActiveFilters, pageWindow, paginate, popularTags, readFilters, writeFilters, type LibraryFilters, type LibraryPost, type Sort } from "./filters";
import { libraryStrings, type LibraryStrings } from "./strings";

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
    // Đổi bộ lọc hay ô tìm thì về trang 1; chỉ bấm số trang mới giữ trang.
    const merged = { ...filters, q: query, page: 1, ...next };
    if (next.q !== undefined) setQuery(next.q);
    // Sang trang khác là một bước lùi được (nút Back về trang trước); đổi bộ lọc thì thay tại chỗ như trước.
    const isPaging = Object.keys(next).length === 1 && next.page !== undefined;
    window.history[isPaging ? "pushState" : "replaceState"](null, "", `${window.location.pathname}${writeFilters(merged)}`);
  };

  return <LibraryView {...props} filters={{ ...filters, q: query }} onChange={update} />;
}

// Phần hiển thị, dùng cả làm khung tĩnh (chưa có query string) trong lúc trình duyệt chưa chạy JS.
export function LibraryView({ locale, posts, cards, options, filters = emptyFilters, onChange }: Props & { filters?: LibraryFilters; onChange?: (next: Partial<LibraryFilters>) => void }) {
  const text = libraryStrings(locale);
  const shown = useMemo(() => applyFilters(posts, filters), [posts, filters]);
  const pageData = paginate(shown, filters.page);
  const resultsRef = useRef<HTMLDivElement>(null);
  const hrefFor = (page: number) => writeFilters({ ...filters, page }) || "?";
  // Link thật (chia sẻ được, mở tab mới được); bấm thường thì đổi trang tại chỗ và cuộn về đầu kết quả.
  const goTo = (page: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onChange || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onChange({ page });
    const top = resultsRef.current?.getBoundingClientRect().top;
    if (top !== undefined) window.scrollTo({ top: window.scrollY + top - 72, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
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

      <div ref={resultsRef} className="mt-6 flex min-h-8 scroll-mt-20 items-center gap-3 border-b border-border pb-3">
        <p className="text-[14px] text-muted-foreground tabular-nums" aria-live="polite">
          {pageData.pageCount > 1 ? (
            <>
              <span className="sm:hidden">{text.count(shown.length, posts.length)}</span>
              <span className="max-sm:hidden">
                {text.range(pageData.from, pageData.to, shown.length)}
                {shown.length !== posts.length && text.filteredFrom(posts.length)}
              </span>
            </>
          ) : (
            text.count(shown.length, posts.length)
          )}
        </p>
        {isFiltered && (
          <Button variant="ghost" size="sm" onClick={clear} className="h-8 px-2 text-primary">
            <X className="size-4" />
            {text.clear}
          </Button>
        )}
      </div>

      {shown.length > 0 ? (
        <>
          <ul className="max-w-[60rem] divide-y divide-border">{pageData.items.map((post) => <li key={post.slug}>{cards[post.slug]}</li>)}</ul>
          {pageData.pageCount > 1 && <Pager text={text} page={pageData.page} pageCount={pageData.pageCount} hrefFor={hrefFor} onPick={goTo} />}
        </>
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

type PagerProps = { text: LibraryStrings; page: number; pageCount: number; hrefFor: (page: number) => string; onPick: (page: number) => (event: MouseEvent<HTMLAnchorElement>) => void };

// Phân trang (evon small-controls): ‹ 1 2 3 4 5 … 7 ›, ô vuông h-10, trang đang xem nền secondary; mũi tên ở hai đầu bị khoá nhưng giữ chỗ.
// Dưới sm: ‹ 2 / 7 ›. Mọi ô là <a href> thật để chia sẻ và mở tab mới.
function Pager({ text, page, pageCount, hrefFor, onPick }: PagerProps) {
  const cell = "inline-flex h-10 min-w-10 items-center justify-center px-2 text-[15px] font-medium tabular-nums transition-colors";
  const arrow = (target: number, label: string, icon: ReactNode) =>
    target < 1 || target > pageCount ? (
      <span aria-disabled="true" aria-label={label} className={cn(cell, "text-muted-foreground/40")}>
        {icon}
      </span>
    ) : (
      <a href={hrefFor(target)} onClick={onPick(target)} aria-label={label} rel={target < page ? "prev" : "next"} className={cn(cell, "text-foreground hover:bg-item-hover")}>
        {icon}
      </a>
    );
  return (
    <nav aria-label={text.pagination} className="mt-2 flex max-w-[60rem] items-center justify-end gap-1 border-t border-border pt-4">
      {arrow(page - 1, text.prevPage, <ChevronLeft className="size-[18px]" />)}
      <span className={cn(cell, "text-muted-foreground sm:hidden")}>{text.pageOf(page, pageCount)}</span>
      <span className="flex items-center gap-1 max-sm:hidden">
        {pageWindow(page, pageCount).map((item, index) =>
          item === "gap" ? (
            <span key={`gap-${index}`} className={cn(cell, "text-muted-foreground")} aria-hidden="true">
              …
            </span>
          ) : (
            <a
              key={item}
              href={hrefFor(item)}
              onClick={onPick(item)}
              aria-label={text.pageLabel(item)}
              aria-current={item === page ? "page" : undefined}
              className={cn(cell, item === page ? "bg-secondary text-foreground" : "text-foreground/75 hover:bg-item-hover hover:text-foreground")}
            >
              {item}
            </a>
          ),
        )}
      </span>
      {arrow(page + 1, text.nextPage, <ChevronRight className="size-[18px]" />)}
    </nav>
  );
}
