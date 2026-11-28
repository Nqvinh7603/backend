"use client";

import { ArrowLeft, Check, ListFilter, Lock, Search } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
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

// Danh sách câu của chủ đề (focus-reader.tsx: ngăn kéo trái, hoặc cột trái cố định khi trình đọc đủ rộng): tên chủ đề,
// "28 câu · 3 đã học" + vạch tiến độ, ô tìm + nút lọc (Chưa học), nhóm nút độ khó (Tất cả / Dễ / Trung bình / Khó),
// danh sách chia nhóm theo độ khó (nhãn 12/600 xám, số câu đẩy phải), dòng 14/20 400 màu chữ menu, đánh số theo "Câu N".
// Câu chưa học không có dấu; ✓ đã học, ● đang xem; câu pro có ổ khoá. Từ sm mỗi câu một dòng (cắt …, `title` xem đủ),
// câu đang xem và màn điện thoại xuống được 2 dòng. Mở ra thì câu đang xem nằm giữa vùng cuộn; chọn câu thì gọi onSelect (đóng ngăn kéo).
type Difficulty = "all" | QuestionLevel;

export function QuestionList({ locale, items, current, topic, onSelect, inset = true }: { locale: Locale; items: ListItem[]; current?: string; topic: { title: string; href: string }; onSelect?: () => void; inset?: boolean }) {
  const strings = interviewStrings(locale);
  const labels = { ...strings.reader, levels: strings.reader.difficulty };
  const store = useProgress();
  const isHydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [onlyNew, setOnlyNew] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("all");
  const learnedOf = (id: string) => isHydrated && isLearned(store.cards, id);
  const learned = items.filter((item) => learnedOf(item.id)).length;
  const needle = slugify(query);
  const numberOf = new Map(items.map((item, index) => [item.slug, index + 1]));
  const visible = items.filter((item) => (!needle || slugify(item.title).includes(needle)) && (!onlyNew || !learnedOf(item.id)) && (difficulty === "all" || item.level === difficulty));
  const groups = LEVEL_ORDER.map((level) => ({ level, rows: visible.filter((item) => item.level === level) })).filter((group) => group.rows.length > 0);

  return (
    <Panel
      topic={topic}
      current={current}
      inset={inset}
      onSelect={onSelect}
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
      filters={
        <div role="radiogroup" aria-label={labels.filterDifficulty} className="flex border border-border bg-card p-0.5">
          {(["all", ...LEVEL_ORDER] as Difficulty[]).map((value) => {
            const isActive = value === difficulty;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setDifficulty(value)}
                className={cn(
                  "h-8 flex-auto cursor-pointer px-2 text-meta font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-item-hover hover:text-foreground",
                )}
              >
                {value === "all" ? labels.filterAll : labels.levels[value]}
              </button>
            );
          })}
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
              <Row key={item.slug} item={item} number={numberOf.get(item.slug) ?? 0} isCurrent={item.slug === current} isDone={learnedOf(item.id)} onSelect={onSelect} />
            ))}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="px-3 py-4 text-ui text-muted-foreground">{labels.empty}</p>}
    </Panel>
  );
}

// inset: chừa chỗ bên phải dòng tên chủ đề cho nút đóng của ngăn kéo (cột cố định không có nút đóng).
function Panel({ topic, current, inset, summary, percent, controls, filters, onSelect, children }: { topic: { title: string; href: string }; current?: string; inset: boolean; summary: string; percent: number; controls: ReactNode; filters: ReactNode; onSelect?: () => void; children: ReactNode }) {
  const listRef = useRef<HTMLDivElement>(null);
  // Đưa câu đang xem vào giữa vùng cuộn của danh sách (chỉ cuộn danh sách, không cuộn trang).
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (!list || !row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 2 + row.offsetHeight / 2;
  }, [current]);
  return (
    <div className="flex h-full min-h-0 flex-col pt-3">
      <div className={cn("shrink-0 px-4", inset && "pr-12")}>
        <Link href={topic.href} onClick={onSelect} className="inline-flex min-h-8 max-w-full items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{topic.title}</span>
        </Link>
      </div>
      <div className="mt-2 shrink-0 px-4">
        <p className="text-meta text-muted-foreground tabular-nums">{summary}</p>
        <div className="mt-1.5 h-0.5 bg-border" aria-hidden="true">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-4">{controls}</div>
        <div className="mt-2">{filters}</div>
      </div>
      <div ref={listRef} className="relative mt-3 min-h-0 flex-1 overflow-y-auto border-t border-border px-1 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}

function Row({ item, number, isCurrent, isDone, onSelect }: { item: ListItem; number: number; isCurrent: boolean; isDone: boolean; onSelect?: () => void }) {
  // Từ sm: một dòng (34px), câu đang xem 2 dòng; điện thoại: 2 dòng.
  const clamp = isCurrent ? "line-clamp-2" : "line-clamp-2 sm:line-clamp-1";
  return (
    <li>
      <Link
        href={item.href}
        prefetch={false}
        onClick={onSelect}
        aria-current={isCurrent ? "page" : undefined}
        title={isCurrent ? undefined : item.title}
        className={cn(
          "relative grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2.5 py-1.5 pr-2 pl-3 text-nav transition-colors sm:py-[7px]",
          isCurrent ? "bg-item-hover font-medium text-foreground before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary" : "text-nav-foreground hover:bg-item-hover hover:text-foreground",
        )}
      >
        <Marker isCurrent={isCurrent} isDone={isDone} />
        <span className={cn(clamp, "min-w-0")}>
          <span className="mr-1.5 text-muted-foreground tabular-nums">{number}.</span>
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
