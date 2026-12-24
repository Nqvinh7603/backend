"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { NextUp } from "./next-up";
import { practiceStrings } from "./strings";

// Mảnh dùng chung của cột phải trang Luyện SQL (features/sql-practice/sql-rail.tsx): thẻ "Tiếp tục", khối có tiêu đề,
// thanh tiến độ, "Cách chấm bài". Trang Bài tập (/project/) từ 13/12/2026 không còn cột phải (features/practice/exercise-hub.tsx).
const hrefOf = (locale: Locale, next: NextUp) => localePath(locale, next.track === "java" ? `/practice/${next.slug}/` : next.track === "sql" ? `/practice/sql/${next.slug}/` : `/project/${next.slug}/`);

// Thẻ "Tiếp tục": việc đang dở hoặc bài kế tiếp (pickNextUp). Chưa đọc kho tiến độ thì giữ chỗ để khỏi nhảy.
export function ContinueBlock({ locale, next, isHydrated }: { locale: Locale; next: NextUp | null; isHydrated: boolean }) {
  const text = practiceStrings(locale).rail;
  return (
    <section aria-label={text.continue} className="overflow-clip rounded-2xl border border-border bg-card">
      <h2 className="px-4 pt-4 text-label text-muted-foreground">{text.continue}</h2>
      {!isHydrated ? (
        <div className="h-[4.5rem]" aria-hidden="true" />
      ) : next ? (
        <Link href={hrefOf(locale, next)} prefetch={false} className="group grid min-h-[4.5rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 pt-1 pb-4 transition-colors hover:bg-item-hover">
          <span className="min-w-0">
            <span className="block text-meta text-muted-foreground">{(next.started ? text.started : text.upNext)[next.track]}</span>
            <span className="mt-0.5 line-clamp-2 block text-item text-foreground group-hover:text-primary">{next.title}</span>
          </span>
          <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
      ) : (
        <p className="min-h-[4.5rem] px-4 pt-1 pb-4 text-desc text-muted-foreground">{text.allDone}</p>
      )}
    </section>
  );
}

export function RailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-border bg-card p-4">
      <h2 className="text-label text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function MeterLabel({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3">
      <span className="text-ui font-semibold text-foreground">{label}</span>
      <span className="text-meta text-muted-foreground tabular-nums">{value}</span>
    </p>
  );
}

export function Meter({ label, done, total, value }: { label: string; done: number; total: number; value: string }) {
  return (
    <div>
      <MeterLabel label={label} value={value} />
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <span className="block h-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </span>
    </div>
  );
}

export type GradingKey = "java" | "sql" | "solution" | "lab";

// "Cách chấm bài": chữ tĩnh. `items` chọn các dòng cần (trang Luyện SQL chỉ cần dòng SQL và lời giải).
// `collapsible`: thu gọn sau một dòng bấm mở (trang Bài tập: thông tin phụ, không giành chỗ của danh sách).
export function GradingNote({ locale, items = ["java", "sql", "solution", "lab"], className, collapsible }: { locale: Locale; items?: GradingKey[]; className?: string; collapsible?: boolean }) {
  const text = practiceStrings(locale).rail;
  if (collapsible)
    return (
      <details className={cn("group border-y border-border", className)}>
        <summary className="flex h-11 cursor-pointer list-none items-center justify-between gap-3 text-ui font-semibold text-foreground outline-none hover:text-primary focus-visible:inset-ring-2 focus-visible:inset-ring-ring [&::-webkit-details-marker]:hidden">
          {text.grading}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
        </summary>
        <ul className="grid gap-2 pb-4">
          {items.map((key) => (
            <li key={key} className="text-desc text-muted-foreground">
              {text.gradingItems[key]}
            </li>
          ))}
        </ul>
      </details>
    );
  return (
    <section aria-label={text.grading} className={cn("border-t border-border pt-4", className)}>
      <h2 className="text-label text-muted-foreground">{text.grading}</h2>
      <ul className="mt-2 grid gap-2">
        {items.map((key) => (
          <li key={key} className="text-desc text-muted-foreground">
            {text.gradingItems[key]}
          </li>
        ))}
      </ul>
    </section>
  );
}
