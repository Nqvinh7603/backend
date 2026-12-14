"use client";

import { ArrowRight, ChevronLeft, ChevronRight, SearchX, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { BandPanel, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localePath, type Locale } from "@/lib/i18n";
import type { HistoryMode } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { loadJsonList } from "@/lib/load-json";
import { cn } from "@/lib/utils";
import { emptyFilters, featuredSplit, hasActiveFilters, libraryResults, pageWindow, popularTags, readFilters, writeFilters, type LibraryFilters, type LibraryPost, type Sort } from "./filters";
import { libraryStrings, type LibraryStrings } from "./strings";
import { PostCardView } from "@/features/posts/components/post-card-view";

const ALL = "all";

export type LibraryOptions = {
  // Chip chặng lộ trình (màu chặng = màu nền bìa), theo thứ tự lộ trình.
  stages: { value: string; label: string; color: string; count: number }[];
  areas: { value: string; label: string; count: number }[];
  levels: { value: string; label: string; count: number }[];
  // Tag phổ biến tính trên cả danh sách (server), dùng khi trình duyệt mới có trang đầu.
  tags: { tag: string; count: number }[];
};

// posts: 24 bài đầu (thứ tự mặc định) hoặc cả danh sách; total: số bài thật; indexUrl: JSON cả danh sách (/search/library/).
// title + counts: dải navy đầu trang (h1, 3 con số); tabs: Thư viện / Đọc theo chương, cùng hàng với ô tìm và sắp xếp.
type Props = { locale: Locale; posts: LibraryPost[]; total: number; indexUrl: string; levelLabels: Record<string, string>; options: LibraryOptions; title: string; counts: { posts: number; topics: number; hours: number }; tabs?: ReactNode };

// Bộ lọc đọc và ghi query string (lib/url-state.ts): đổi bộ lọc, sắp xếp, sang trang là một bước Back được (pushState);
// ô tìm ghi sau khi ngừng gõ ~220 ms (lib/use-search-field.ts), lần đầu push, các lần sau trong cùng lượt gõ thì replace.
export function LibraryBrowser(props: Props) {
  const searchParams = useSearchParams();
  const [all, setAll] = useState<LibraryPost[] | null>(null);
  useEffect(() => {
    let isCancelled = false;
    void loadJsonList<LibraryPost>(props.indexUrl).then((list) => {
      if (!isCancelled && list.length > 0) setAll(list);
    });
    return () => {
      isCancelled = true;
    };
  }, [props.indexUrl]);
  const filters = readFilters(searchParams);
  const write = (next: LibraryFilters, mode: HistoryMode) => {
    const search = writeFilters(next);
    if (search === window.location.search) return;
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", `${window.location.pathname}${search}`);
  };
  // Đổi bộ lọc hay ô tìm thì về trang 1; chỉ bấm số trang mới giữ trang.
  const update = (next: Partial<LibraryFilters>) => write({ ...filters, page: 1, ...next }, "push");
  const search = useSearchField(filters.q, (q, mode) => write({ ...readFilters(new URLSearchParams(window.location.search)), q, page: 1 }, mode));

  return <LibraryView {...props} posts={all ?? props.posts} total={all?.length ?? props.total} filters={filters} search={search.inputProps} onChange={update} />;
}

type SearchProps = ReturnType<typeof useSearchField>["inputProps"];

// Phần hiển thị, dùng cả làm khung tĩnh (chưa có query string) trong lúc trình duyệt chưa chạy JS.
// Phương án A "bớt chữ, thêm hình" (06/12/2026): đầu trang gọn (tên, một dòng số liệu, ô tìm + sắp xếp), hàng chip chặng có
// ô màu (lọc một chạm), "Lọc thêm" mở khu vực / cấp độ / tag (vẫn là ?area= ?level= ?tag=), trang 1 có một bài nổi bật
// lớn + hai bài phụ, rồi lưới 4 cột card gọn (bìa, chặng, tiêu đề, phút đọc, cấp độ).
export function LibraryView({ locale, posts, total, levelLabels, options, title, counts, tabs, filters: current = emptyFilters, search, onChange }: Props & { filters?: LibraryFilters; search?: SearchProps; onChange?: (next: Partial<LibraryFilters>) => void }) {
  // Khoá theo giá trị, không theo object: lọc 100+ bài chỉ chạy lại khi bộ lọc thật sự đổi, không theo từng lần render.
  const { q, stage, area, level, tag, sort, page } = current;
  const filters = useMemo(() => ({ q, stage, area, level, tag, sort, page }), [q, stage, area, level, tag, sort, page]);
  const text = libraryStrings(locale);
  const pageData = useMemo(() => libraryResults(posts, total, filters), [posts, total, filters]);
  const resultsRef = useRef<HTMLDivElement>(null);
  const extraCount = [area, level, tag].filter(Boolean).length;
  const [isMoreOpen, setMoreOpen] = useState(false);
  const showMore = isMoreOpen || extraCount > 0;
  const hrefFor = (page: number) => writeFilters({ ...filters, page }) || "?";
  const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) => Boolean(onChange) && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0;
  // Link thật (chia sẻ được, mở tab mới được); bấm thường thì đổi trang tại chỗ và cuộn về đầu kết quả.
  const goTo = (page: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onChange?.({ page });
    const top = resultsRef.current?.getBoundingClientRect().top;
    if (top !== undefined) window.scrollTo({ top: window.scrollY + top - 72, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const stageHref = (value: string) => writeFilters({ ...filters, stage: value, page: 1 }) || "?";
  const pickStage = (value: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onChange?.({ stage: value });
  };
  const tags = useMemo(() => {
    const list = posts.length >= total ? popularTags(posts) : [...options.tags];
    if (filters.tag && !list.some((item) => item.tag === filters.tag)) list.unshift({ tag: filters.tag, count: posts.filter((post) => post.tags.includes(filters.tag)).length });
    return list;
  }, [posts, total, options.tags, filters.tag]);
  const isFiltered = hasActiveFilters(filters);
  const clear = () => onChange?.({ ...emptyFilters, sort: filters.sort });
  const pick = (key: "area" | "level" | "tag") => (value: string) => onChange?.({ [key]: value === ALL ? "" : value });
  const split = featuredSplit(pageData.items, pageData.page, filters.q);
  const labelsOf = (post: LibraryPost) => ({ minutes: text.minutes(post.minutes), level: post.level ? levelLabels[post.level] : undefined, locked: text.locked });
  const chip = "inline-flex h-9 shrink-0 items-center gap-2 border px-3 text-ui transition-colors";
  const searchProps = search ?? { value: "", onValueChange: () => {}, onClear: () => {}, readOnly: true };

  return (
    <>
      {/* Dải navy (14/12/2026, cùng ngôn ngữ trang Bài tập): tên, một câu, 3 con số thật; bên phải số bài theo chặng lộ trình
          (thanh mảnh màu chặng, bấm để lọc như chip bên dưới). Dải hẹp: bỏ khung, hàng chip bên dưới đã đủ. */}
      <HubBand
        labelledBy="library-title"
        panel={
          <BandPanel tab={text.byStage} label={text.stats.posts} className="hidden @min-[52rem]:flex">
            <ul className="grid gap-px py-2">
              {options.stages.map((item) => {
                const max = Math.max(...options.stages.map((stage) => stage.count));
                return (
                  <li key={item.value}>
                    <a href={stageHref(item.value)} onClick={pickStage(item.value)} aria-current={filters.stage === item.value ? "true" : undefined} className="grid h-8 grid-cols-[minmax(0,11rem)_minmax(0,1fr)_2.5rem] items-center gap-3 px-4 text-meta text-foreground/90 outline-none transition-colors hover:bg-white/[0.05] focus-visible:inset-ring-2 focus-visible:inset-ring-ring aria-[current]:bg-white/[0.08]">
                      <span className="truncate">{item.label}</span>
                      <span className="h-1.5 bg-white/[0.08]" aria-hidden="true">
                        <span className="block h-full" style={{ width: `${(item.count / max) * 100}%`, backgroundColor: `color-mix(in srgb, ${item.color} 75%, white)` }} />
                      </span>
                      <span className="text-right text-muted-foreground tabular-nums">{item.count}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </BandPanel>
        }
      >
        <BandTitle id="library-title" title={title} lead={text.lead} />
        <BandStats>
          <BandStat label={text.stats.posts}>{counts.posts}</BandStat>
          <BandStat label={text.stats.topics}>{counts.topics}</BandStat>
          <BandStat label={text.stats.hours}>{counts.hours}</BandStat>
        </BandStats>
        {/* Bài đầu theo thứ tự mặc định (nổi bật, rồi mới nhất): có sẵn trong HTML, không đổi sau khi tải. */}
        {posts[0] && (
          <div className="mt-6">
            <p className="text-meta text-muted-foreground">{posts[0].featured ? text.band.featured : text.band.latest}</p>
            <p className="mt-1 line-clamp-2 text-subhead text-balance text-foreground wrap-anywhere">{posts[0].title}</p>
            <Button asChild className="press mt-3">
              <Link href={localePath(locale, `/posts/${posts[0].slug}/`)} prefetch={false}>
                {text.band.read}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </HubBand>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">{tabs}</div>
        <div className="flex gap-2 sm:pb-1">
          <SearchInput {...searchProps} placeholder={text.search} aria-label={text.searchLabel} clearLabel={text.clearSearch} className="min-w-0 flex-1 sm:w-64 sm:flex-none" inputClassName="h-10 bg-card" />
          <Select value={filters.sort} onValueChange={(value) => onChange?.({ sort: value as Sort })} disabled={!onChange}>
            <SelectTrigger className="h-10 w-auto shrink-0 bg-card" aria-label={text.sort}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {(Object.keys(text.sorts) as Sort[]).map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {text.sorts[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-6 flex items-start gap-2">
        <nav aria-label={text.stage} className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {[{ value: "", label: text.allStages, color: "", count: total }, ...options.stages].map((item) => {
            const isActive = filters.stage === item.value;
            return (
              <a
                key={item.value || "all"}
                href={stageHref(item.value)}
                onClick={pickStage(item.value)}
                aria-current={isActive ? "true" : undefined}
                className={cn(chip, isActive ? "border-foreground bg-foreground font-semibold text-background" : "border-border bg-card text-foreground hover:border-border-strong")}
              >
                {item.color && <span className="size-2.5 shrink-0" style={{ backgroundColor: item.color }} aria-hidden="true" />}
                {item.label}
                <span className={cn("tabular-nums", isActive ? "text-background/70" : "text-muted-foreground")}>{item.count}</span>
              </a>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          aria-expanded={showMore}
          aria-controls="library-more"
          title={text.more}
          className={cn(chip, "cursor-pointer border-border bg-card text-foreground hover:border-border-strong", showMore && "border-border-strong")}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span className="max-sm:sr-only">{text.more}</span>
          {extraCount > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center bg-primary px-1 text-tag text-primary-foreground tabular-nums">{extraCount}</span>}
        </button>
      </div>
      {showMore && (
        <div id="library-more" className="mt-2 grid grid-cols-1 gap-2 border border-border bg-card p-3 sm:grid-cols-3">
          <FilterSelect label={text.area} value={filters.area} allLabel={text.allAreas} onValueChange={pick("area")} items={options.areas} />
          <FilterSelect label={text.level} value={filters.level} allLabel={text.allLevels} onValueChange={pick("level")} items={options.levels} />
          <FilterSelect label={text.tag} value={filters.tag} allLabel={text.allTags} onValueChange={pick("tag")} items={tags.map(({ tag, count }) => ({ value: tag, label: `#${tag}`, count }))} />
        </div>
      )}

      <div ref={resultsRef} className="scroll-mt-20">
        {pageData.isPending ? (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
            {Array.from({ length: 8 }, (_, index) => (
              <li key={index} className="aspect-[4/5] animate-pulse border border-border bg-muted motion-reduce:animate-none" />
            ))}
          </ul>
        ) : pageData.shownCount > 0 ? (
          <>
            {split.featured && (
              <section className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
                {/* Bìa bài nổi bật là ảnh lớn nhất màn đầu (LCP): tải ngay. */}
                <PostCardView post={split.featured} locale={locale} priority size="feature" labels={labelsOf(split.featured)} className="lg:h-auto" />
                <ul className="grid grid-cols-1 gap-5">
                  {split.secondary.map((post) => (
                    <li key={post.slug} className="min-w-0">
                      <PostCardView post={post} locale={locale} labels={labelsOf(post)} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className={split.featured ? "mt-10" : "mt-8"}>
              <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="text-subhead text-foreground">{text.allPosts}</h2>
                <div className="flex items-center gap-2">
                  <p className="text-ui text-muted-foreground tabular-nums" aria-live="polite">
                    {pageData.pageCount > 1 ? (
                      <>
                        <span className="sm:hidden">{text.count(pageData.shownCount, total)}</span>
                        <span className="max-sm:hidden">
                          {text.range(pageData.from, pageData.to, pageData.shownCount)}
                          {pageData.shownCount !== total && text.filteredFrom(total)}
                        </span>
                      </>
                    ) : (
                      text.count(pageData.shownCount, total)
                    )}
                  </p>
                  {isFiltered && (
                    <Button variant="ghost" size="sm" onClick={clear} className="h-8 px-2 text-primary">
                      <X className="size-4" />
                      {text.clear}
                    </Button>
                  )}
                </div>
              </div>
              <ul className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {split.rest.map((post, index) => (
                  <li key={post.slug} className="min-w-0">
                    {/* Không có bài nổi bật (trang sau, đang tìm): hàng đầu tải bìa ngay; còn lại tải lười. */}
                    <PostCardView post={post} locale={locale} priority={!split.featured && pageData.page === 1 && index < 4} labels={labelsOf(post)} />
                  </li>
                ))}
              </ul>
              {pageData.pageCount > 1 && <Pager text={text} page={pageData.page} pageCount={pageData.pageCount} hrefFor={hrefFor} onPick={goTo} />}
            </section>
          </>
        ) : (
          <div className="flex flex-col items-start py-12">
            <SearchX className="size-6 text-muted-foreground" />
            <h2 className="mt-4 text-item text-foreground">{text.emptyTitle}</h2>
            <p className="mt-1 text-ui text-muted-foreground">{text.emptyBody}</p>
            <Button variant="outline" onClick={clear} className="mt-5">
              {text.clear}
            </Button>
          </div>
        )}
      </div>
    </>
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
              <span className="text-meta text-muted-foreground tabular-nums">{item.count}</span>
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
  const cell = "inline-flex h-10 min-w-10 items-center justify-center px-2 text-ui font-medium tabular-nums transition-colors";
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
    <nav aria-label={text.pagination} className="mt-8 flex items-center justify-center gap-1 border-t border-border pt-5">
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
              className={cn(cell, item === page ? "bg-secondary text-foreground" : "text-foreground hover:bg-item-hover hover:text-foreground")}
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
