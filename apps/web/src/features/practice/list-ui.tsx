"use client";

import { Check, Circle, CircleDot } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { ExerciseStatus } from "./filters";
import { percent, type Tally } from "./progress-groups";
import { DIFFICULTIES, type Difficulty } from "./types";

// Mảnh dùng chung của danh sách bài Java và SQL trên /project/: thẻ tiến độ theo độ khó, hàng chip lọc, đầu nhóm có
// tiến độ, biểu tượng trạng thái. Cùng kiểu thanh công cụ của bảng quản trị (ô tìm h-9, chip h-8), không thêm khung.

export function ProgressBar({ tally, className }: { tally: Tally; className?: string }) {
  return (
    <span className={cn("block h-1 overflow-hidden bg-muted", className)} aria-hidden="true">
      <span className="block h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${percent(tally)}%` }} />
    </span>
  );
}

// Ba thẻ Dễ / Vừa / Khó: "x/y bài" và thanh mảnh. Bấm thẻ = lọc theo độ khó đó (bấm lại để bỏ).
export function LevelCards({ label, levels, names, count, filterLabel, active, onPick }: { label: string; levels: Record<Difficulty, Tally>; names: Record<Difficulty, string>; count: (done: number, total: number) => string; filterLabel: (name: string) => string; active: Difficulty | ""; onPick?: (level: Difficulty | "") => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:gap-3">
      {DIFFICULTIES.map((level) => {
        const tally = levels[level];
        const pressed = active === level;
        return (
          <button
            key={level}
            type="button"
            disabled={!onPick || tally.total === 0}
            aria-pressed={pressed}
            title={filterLabel(names[level])}
            onClick={() => onPick?.(pressed ? "" : level)}
            className={cn("flex min-w-0 flex-col gap-2 border bg-card px-3 py-3 text-left transition-colors sm:px-4", pressed ? "border-primary" : "border-border hover:border-border-strong", "disabled:cursor-default disabled:opacity-60")}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-ui font-semibold text-foreground">{names[level]}</span>
              <span className="text-meta whitespace-nowrap text-muted-foreground tabular-nums">{count(tally.done, tally.total)}</span>
            </span>
            <ProgressBar tally={tally} />
          </button>
        );
      })}
    </div>
  );
}

export type Chip<T extends string> = { value: T; label: string };

// Một nhóm chip chọn một (chip đầu "Tất cả" mang giá trị ""). Bấm chip đang chọn thì về "Tất cả".
export function ChipGroup<T extends string>({ label, value, chips, onChange, disabled }: { label: string; value: T | ""; chips: Chip<T | "">[]; onChange: (value: T | "") => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {chips.map((chip) => {
        const pressed = chip.value === value;
        return (
          <button
            key={chip.value || "all"}
            type="button"
            aria-pressed={pressed}
            disabled={disabled}
            onClick={() => onChange(pressed ? "" : chip.value)}
            className={cn("inline-flex h-8 items-center border px-3 text-ui whitespace-nowrap transition-colors disabled:opacity-60", pressed ? "border-foreground/70 bg-muted font-semibold text-foreground" : "border-border bg-card text-muted-foreground hover:bg-item-hover hover:text-foreground")}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

export function GroupHeader({ id, title, tally, text }: { id: string; title: string; tally: Tally; text: string }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b border-border pb-2">
      <h3 id={id} className="text-ui font-semibold text-foreground">
        {title}
      </h3>
      <span className="flex items-center gap-2.5">
        <span className="text-meta text-muted-foreground tabular-nums">{text}</span>
        <ProgressBar tally={tally} className="w-16" />
      </span>
    </div>
  );
}

export function StatusIcon({ status, label }: { status: ExerciseStatus | undefined; label: string | undefined }) {
  const icon = status === "done" ? <Check className="size-4 text-success" strokeWidth={3} /> : status === "attempted" ? <CircleDot className="size-4 text-primary" /> : <Circle className="size-4 text-border-strong" />;
  return (
    <span className="flex h-6 items-center" title={label}>
      <span aria-hidden="true">{icon}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function Toolbar({ search, children }: { search: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
      <div className="w-full lg:w-64">{search}</div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
    </div>
  );
}
