"use client";

import { ArrowLeft, Check, ListFilter, ListOrdered, Lock, Search } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";
import { isLearned, type QuestionLevel } from "./deck";
import { interviewStrings } from "./strings";

// Chỉ những gì danh sách cần (không tag, không đáp án): trang câu hỏi gửi cả chủ đề xuống trình duyệt.
// access "pro": câu bí kíp, hiện ổ khoá nhỏ (đáp án chỉ mở cho Pro; Pro vẫn thấy khoá để biết câu nào tính vào hạn mức ngày).
export type ListItem = { id: string; slug: string; title: string; level: QuestionLevel; access?: "free" | "pro"; href: string };

const LEVEL_ORDER: QuestionLevel[] = ["junior", "mid", "senior"];

// Cột trái của trình đọc câu hỏi: tên chủ đề, "28 câu · 3 đã học" + vạch tiến độ, ô tìm + nút lọc (Chưa học),
// danh sách chia nhóm theo cấp (nhãn 12/600 xám, số câu đẩy phải), dòng 14/20 400 màu chữ menu (72%) để cột lùi sau đáp án.
// Câu chưa học không có dấu; ✓ đã học, ● đang xem. Từ lg là cột dính 300px tự cuộn, mỗi câu một dòng (cắt …, `title` để xem đủ),
// riêng câu đang xem xuống được 2 dòng; màn hẹp là nút "Danh sách câu" mở cùng danh sách trong sheet trái, mỗi câu 2 dòng.
export function QuestionList({ locale, items, current, topic }: { locale: Locale; items: ListItem[]; current?: string; topic: { title: string; href: string } }) {
  const strings = interviewStrings(locale);
  const labels = { ...strings.reader, levels: strings.levels };
  const store = useProgress();
  const isHydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [onlyNew, setOnlyNew] = useState(false);
  const [isSheetOpen, setSheetOpen] = useState(false);
  const learnedOf = (id: string) => isHydrated && isLearned(store.cards, id);
  const learned = items.filter((item) => learnedOf(item.id)).length;
  const needle = slugify(query);
  const visible = items.filter((item) => (!needle || slugify(item.title).includes(needle)) && (!onlyNew || !learnedOf(item.id)));
  const groups = LEVEL_ORDER.map((level) => ({ level, rows: visible.filter((item) => item.level === level) })).filter((group) => group.rows.length > 0);

  const panel = (inSheet: boolean) => (
    <Panel
      inSheet={inSheet}
      topic={topic}
      summary={labels.summary(items.length, learned)}
      percent={items.length ? (learned / items.length) * 100 : 0}
      controls={
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={labels.search} aria-label={labels.search} className="h-10 bg-card pl-9 text-ui" />
          </div>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label={labels.filter} title={labels.filter} className={cn("relative shrink-0", onlyNew && "text-primary")}>
                <ListFilter />
                {onlyNew && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" aria-hidden="true" />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44 rounded-none border border-border p-1">
              <DropdownMenuCheckboxItem checked={onlyNew} onCheckedChange={(value) => setOnlyNew(value === true)} className="rounded-none py-1.5 text-ui">
                {labels.filterNew}
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      }
    >
      {groups.map((group) => (
        <section key={group.level} aria-label={labels.levels[group.level]} className="pt-4 first:pt-0">
          <h3 className="flex items-baseline justify-between gap-3 px-3 pb-1.5 text-label text-muted-foreground">
            {labels.levels[group.level]}
            <span className="tabular-nums">{group.rows.length}</span>
          </h3>
          <ul>
            {group.rows.map((item) => (
              <Row key={item.slug} item={item} isCurrent={item.slug === current} isDone={learnedOf(item.id)} isCompact={!inSheet} onSelect={inSheet ? () => setSheetOpen(false) : undefined} />
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="px-3 py-4 text-ui text-muted-foreground">{labels.empty}</p>}
    </Panel>
  );

  return (
    <>
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <Link href={topic.href} className="inline-flex h-8 min-w-0 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{topic.title}</span>
        </Link>
        <Button variant="outline" size="sm" onClick={() => setSheetOpen(true)} aria-haspopup="dialog" className="shrink-0">
          <ListOrdered />
          {labels.openList}
        </Button>
      </div>
      <Sheet open={isSheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="left"
          className="w-[min(20rem,88vw)] gap-0 bg-background p-0 [&>button]:top-2 [&>button]:right-2"
          // Không tự focus ô tìm (điện thoại sẽ bật bàn phím che danh sách): focus câu đang xem.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>("[aria-current=page]")?.focus({ preventScroll: true });
          }}
        >
          <SheetTitle className="sr-only">{labels.list}</SheetTitle>
          {isSheetOpen && panel(true)}
        </SheetContent>
      </Sheet>
      <aside aria-label={labels.list} className="hidden min-w-0 lg:block">
        {panel(false)}
      </aside>
    </>
  );
}

function Panel({ inSheet, topic, summary, percent, controls, children }: { inSheet: boolean; topic: { title: string; href: string }; summary: string; percent: number; controls: ReactNode; children: ReactNode }) {
  const listRef = useRef<HTMLDivElement>(null);
  // Đưa câu đang xem vào giữa vùng cuộn của cột (chỉ cuộn cột, không cuộn trang).
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (!list || !row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 2 + row.offsetHeight / 2;
  }, []);
  return (
    <div className={cn("flex min-h-0 flex-col", inSheet ? "h-full pt-3" : "sticky top-20 max-h-[calc(100dvh-6.5rem)]")}>
      <div className={cn("shrink-0", inSheet ? "px-4 pr-12" : "")}>
        <Link href={topic.href} className="inline-flex min-h-8 max-w-full items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{topic.title}</span>
        </Link>
      </div>
      <div className={cn("mt-2 shrink-0", inSheet && "px-4")}>
        <p className="text-meta text-muted-foreground tabular-nums">{summary}</p>
        <div className="mt-1.5 h-0.5 bg-border" aria-hidden="true">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-4">{controls}</div>
      </div>
      <div ref={listRef} className={cn("relative mt-3 min-h-0 flex-1 overflow-y-auto border-t border-border py-3", inSheet && "px-1")}>
        {children}
      </div>
    </div>
  );
}

function Row({ item, isCurrent, isDone, isCompact, onSelect }: { item: ListItem; isCurrent: boolean; isDone: boolean; isCompact: boolean; onSelect?: () => void }) {
  // Cột lg: một dòng (34px), câu đang xem 2 dòng; sheet ở điện thoại: 2 dòng như cũ.
  const clamp = isCompact && !isCurrent ? "truncate" : "line-clamp-2";
  return (
    <li>
      <Link
        href={item.href}
        prefetch={false}
        onClick={onSelect}
        aria-current={isCurrent ? "page" : undefined}
        title={isCompact && !isCurrent ? item.title : undefined}
        className={cn(
          "relative grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2.5 pr-2 pl-3 text-nav transition-colors",
          isCompact ? "py-[7px]" : "py-1.5",
          isCurrent ? "bg-item-hover font-medium text-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary" : "text-nav-foreground hover:bg-item-hover hover:text-foreground",
        )}
      >
        <Marker isCurrent={isCurrent} isDone={isDone} />
        <span className={cn(clamp, "min-w-0")}>
          {item.access === "pro" && <Lock className="mr-1.5 inline size-3 -translate-y-px text-muted-foreground" aria-label="Pro" />}
          {item.title}
        </span>
      </Link>
    </li>
  );
}

// Câu chưa học để trống (bỏ vòng rỗng cho cột đỡ rối); ✓ đã học, ● đang xem
// (đang xem mà đã học thì vẫn là dấu tích, để nút "Đánh dấu đã học" thấy ngay ở đây).
function Marker({ isCurrent, isDone }: { isCurrent: boolean; isDone: boolean }) {
  if (isDone) return <Check className="mt-[3px] size-3.5 text-success" strokeWidth={2.5} aria-label="✓" />;
  if (isCurrent) return <span className="mt-[6px] ml-[3px] size-2 rounded-full bg-primary" aria-hidden="true" />;
  return <span aria-hidden="true" />;
}
