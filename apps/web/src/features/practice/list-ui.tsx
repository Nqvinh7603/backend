"use client";

import { Check, Circle, CircleDot, LockKeyhole, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { DifficultyMeter } from "./difficulty-meter";
import type { ExerciseStatus } from "./filters";
import { percent, type Tally } from "./progress-groups";
import { DIFFICULTIES, type Difficulty } from "./types";

// Mảnh dùng chung của danh sách bài Java và SQL (/project/, /practice/sql/). Một thanh công cụ (ngôn ngữ, ô tìm, nút
// Bộ lọc mở popover), một dòng tiến độ có ba nút lọc độ khó, hàng lọc đang áp (bỏ từng cái bằng ×), rồi các nhóm có
// đầu nhóm dính khi cuộn. Dòng bài: một hàng ở vùng rộng (loại bài, độ khó, phút thành cột), hai hàng ở vùng hẹp.

// Ô đầu thanh công cụ (nút Java | SQL trên /project/). Trang không có ngôn ngữ (/practice/sql/) thì bỏ trống.
export const ToolbarLead = createContext<ReactNode>(null);

export type SummaryState = "ready" | "loading" | "guest";

export function ProgressBar({ tally, className }: { tally: Tally; className?: string }) {
  return (
    <span className={cn("block h-1 overflow-hidden rounded-full bg-muted", className)} aria-hidden="true">
      <span className="block h-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${percent(tally) / 100})` }} />
    </span>
  );
}

export function Toolbar({ search, filter }: { search: ReactNode; filter: ReactNode }) {
  const lead = useContext(ToolbarLead);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {lead}
      <div className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-2">
        <div className="min-w-0 flex-1 @min-[48rem]:max-w-sm">{search}</div>
        {filter}
      </div>
    </div>
  );
}

const Pulse = ({ className }: { className?: string }) => <span className={cn("inline-block animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)} aria-hidden="true" />;

// "Đã xong 3/36" rồi ba nút Dễ / Vừa / Khó (x/y, bấm để lọc, bấm lại để bỏ). Khách và lúc đang tải chỉ hiện số bài.
export function ProgressSummary({ state, levels, names, active, onPick, labels, children }: { state: SummaryState; levels: Record<Difficulty, Tally>; names: Record<Difficulty, string>; active: Difficulty | ""; onPick?: (level: Difficulty | "") => void; labels: { done: (done: number, total: number) => string; total: (total: number) => string; group: string; filter: (name: string) => string }; children?: ReactNode }) {
  const total = DIFFICULTIES.reduce((sum, level) => sum + levels[level].total, 0);
  const done = DIFFICULTIES.reduce((sum, level) => sum + levels[level].done, 0);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p className="text-ui font-semibold text-foreground tabular-nums">{state === "ready" ? labels.done(done, total) : state === "loading" ? <Pulse className="h-4 w-24 align-middle" /> : labels.total(total)}</p>
      <div role="group" aria-label={labels.group} className="-mx-2 flex flex-wrap items-center">
        {DIFFICULTIES.map((level) => {
          const tally = levels[level];
          const pressed = active === level;
          return (
            <button
              key={level}
              type="button"
              disabled={!onPick || tally.total === 0}
              aria-pressed={pressed}
              title={labels.filter(names[level])}
              onClick={() => onPick?.(pressed ? "" : level)}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-meta whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60",
                pressed ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground",
              )}
            >
              <DifficultyMeter difficulty={level} label={names[level]} className="text-current" />
              <span className="tabular-nums">{state === "ready" ? `${tally.done}/${tally.total}` : tally.total}</span>
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}

export type FilterOption = { value: string; label: string };
export type FilterGroup = { key: string; label: string; value: string; options: FilterOption[] };

// Nút "Bộ lọc" mở một form nhỏ: mỗi nhóm một hàng lựa chọn (radio, chọn một; lựa chọn đầu là "tất cả" = ""). Đổi trong
// khung chỉ sửa bản nháp; Áp dụng mới lọc (một bước Back). Esc / bấm ra ngoài là bỏ nháp; mở lại thì nháp = bộ lọc đang áp.
export function FilterPopover({ groups, onApply, disabled, labels }: { groups: FilterGroup[]; onApply: (values: Record<string, string>) => void; disabled?: boolean; labels: { button: string; apply: string; clear: string } }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const active = groups.filter((group) => group.value).length;
  const apply = (values: Record<string, string>) => {
    onApply(values);
    setOpen(false);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(Object.fromEntries(groups.map((group) => [group.key, group.value])));
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled} className="bg-card">
          <SlidersHorizontal aria-hidden="true" />
          {labels.button}
          {active > 0 && <span className="text-primary tabular-nums">{active}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex flex-col gap-4 p-4">
          {groups.map((group) => (
            <fieldset key={group.key}>
              <legend className="text-label text-muted-foreground">{group.label}</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {group.options.map((option) => {
                  const checked = (draft[group.key] ?? "") === option.value;
                  return (
                    <label
                      key={option.value || "all"}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center rounded-lg px-3 text-ui whitespace-nowrap transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                        checked ? "bg-primary-light font-medium text-primary inset-ring-1 inset-ring-primary" : "bg-muted text-foreground hover:bg-item-hover",
                      )}
                    >
                      <input type="radio" name={`filter-${group.key}`} value={option.value} checked={checked} onChange={() => setDraft((prev) => ({ ...prev, [group.key]: option.value }))} className="sr-only" />
                      {option.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <button
            type="button"
            disabled={!active && !groups.some((group) => draft[group.key])}
            onClick={() => apply(Object.fromEntries(groups.map((group) => [group.key, ""])))}
            className="inline-flex min-h-6 cursor-pointer items-center text-ui text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:cursor-default disabled:opacity-50 disabled:hover:no-underline"
          >
            {labels.clear}
          </button>
          <Button size="sm" onClick={() => apply(draft)}>
            {labels.apply}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export type ActiveChip = { key: string; label: string; removeLabel: string; onRemove: () => void };

// Hàng "Hiển thị x/y bài [Đang làm ×] [Spring ×] Xoá bộ lọc": chỉ hiện khi đang lọc. Chip là lọc đặt trong popover
// (không thấy từ ngoài); ô tìm và độ khó đã hiện ở trên nên không lặp lại. Số kết quả đọc cho trình đọc màn hình qua
// vùng aria-live luôn có mặt.
export function ActiveFilters({ isActive, shown, chips, onClear, clearLabel }: { isActive: boolean; shown: string; chips: ActiveChip[]; onClear: () => void; clearLabel: string }) {
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {shown}
      </p>
      {isActive && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-meta text-muted-foreground tabular-nums" aria-hidden="true">
            {shown}
          </span>
          {chips.map((chip) => (
            <button key={chip.key} type="button" aria-label={chip.removeLabel} onClick={chip.onRemove} className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-border-strong bg-card pr-1.5 pl-2.5 text-meta text-foreground transition-colors outline-none hover:bg-item-hover focus-visible:ring-2 focus-visible:ring-ring">
              {chip.label}
              <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={onClear} className="inline-flex min-h-6 cursor-pointer items-center text-meta font-semibold text-primary underline-offset-4 hover:underline">
            {clearLabel}
          </button>
        </div>
      )}
    </>
  );
}

// Đầu nhóm dính dưới header của app (h-14) khi cuộn: tên nhóm, x/y đã xong (khách / đang tải: số bài), thanh mảnh.
export function GroupHeader({ id, title, tally, text, showProgress }: { id: string; title: string; tally: Tally; text: string; showProgress: boolean }) {
  return (
    <div className="sticky top-14 z-10 flex h-11 items-center justify-between gap-4 bg-background px-1">
      <h3 id={id} className="truncate text-ui font-semibold text-foreground">
        {title}
      </h3>
      <span className="flex shrink-0 items-center gap-2.5">
        <span className="text-meta text-muted-foreground tabular-nums">{text}</span>
        {showProgress && <ProgressBar tally={tally} className="w-12" />}
      </span>
    </div>
  );
}

export function StatusIcon({ status, label, loading }: { status: ExerciseStatus | undefined; label: string | undefined; loading?: boolean }) {
  if (loading && !status) return <span className="flex h-6 items-center" aria-hidden="true"><Pulse className="size-4" /></span>;
  const icon = status === "done" ? <Check className="size-4 text-success" strokeWidth={3} /> : status === "attempted" ? <CircleDot className="size-4 text-primary" /> : <Circle className="size-4 text-border-strong" />;
  return (
    <span className="flex h-6 items-center" title={label}>
      <span aria-hidden="true">{icon}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export type RowKind = { label: string; icon: ReactNode };

// Một bài: trạng thái, tên (+ Pro / Chỉ Pro, nhãn phụ), rồi loại bài, độ khó, phút. Vùng danh sách từ 36rem: một hàng,
// ba cột phải thẳng hàng (loại bài chỉ còn icon dưới 48rem); hẹp hơn: dòng phụ dưới tên.
export function ExerciseRow({ href, title, status, statusLabel, loading, badge, tag, kind, difficulty, difficultyLabel, minutes }: { href: string; title: string; status: ExerciseStatus | undefined; statusLabel: string | undefined; loading?: boolean; badge?: string; tag?: string; kind: RowKind; difficulty: Difficulty; difficultyLabel: string; minutes: string }) {
  const kindCell = (
    <span className="inline-flex items-center gap-1.5" title={kind.label}>
      {kind.icon}
      <span className="@min-[36rem]:@max-[48rem]:sr-only">{kind.label}</span>
    </span>
  );
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="group grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 px-3 py-2.5 transition-colors outline-none hover:bg-item-hover focus-visible:bg-item-hover focus-visible:inset-ring-2 focus-visible:inset-ring-ring @min-[36rem]:grid-cols-[1.25rem_minmax(0,1fr)_1rem_5.5rem_3.5rem] @min-[36rem]:items-center @min-[36rem]:px-4 @min-[48rem]:grid-cols-[1.25rem_minmax(0,1fr)_8.5rem_5.5rem_3.5rem]"
      >
        <StatusIcon status={status} label={statusLabel} loading={loading} />
        <span className="min-w-0">
          <span className="text-ui font-medium text-foreground group-hover:text-primary">{title}</span>
          {badge && (
            <span className="ml-2 inline-flex h-5 items-center gap-1 rounded-md bg-primary/8 px-1.5 align-[1px] text-meta font-medium whitespace-nowrap text-primary">
              <LockKeyhole className="size-3" aria-hidden="true" />
              {badge}
            </span>
          )}
          {tag && <span className="ml-2 text-meta whitespace-nowrap text-muted-foreground">{tag}</span>}
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted-foreground @min-[36rem]:hidden">
            {kindCell}
            <DifficultyChip difficulty={difficulty} label={difficultyLabel} />
            <span className="tabular-nums">{minutes}</span>
          </span>
        </span>
        <span className="hidden text-meta text-muted-foreground @min-[36rem]:block">{kindCell}</span>
        <span className="hidden @min-[36rem]:block">
          <DifficultyChip difficulty={difficulty} label={difficultyLabel} />
        </span>
        <span className="hidden text-right text-meta text-muted-foreground tabular-nums @min-[36rem]:block">{minutes}</span>
      </Link>
    </li>
  );
}

// Độ khó thành nhãn nhỏ (nền xám, ba vạch + chữ): đọc nhanh khi lướt danh sách dài.
export function DifficultyChip({ difficulty, label }: { difficulty: Difficulty; label: string }) {
  return (
    <span className="inline-flex h-6 items-center rounded-md bg-muted px-2">
      <DifficultyMeter difficulty={difficulty} label={label} quiet className="text-foreground/80" />
    </span>
  );
}

// Khung trắng bo góc của một nhóm bài: các dòng cách nhau một kẻ tóc.
export const ROWS = "divide-y divide-border overflow-clip rounded-2xl border border-border bg-card";

// Không bài nào khớp: một dòng trong khung. Nút gỡ lọc đã nằm ngay trên (hàng lọc đang áp), không lặp ở đây.
export function EmptyResult({ text }: { text: string }) {
  return <p className="mt-4 rounded-2xl border border-border bg-card px-4 py-4 text-ui text-muted-foreground">{text}</p>;
}
