"use client";

import { Check, ChevronDown, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useStepDone } from "./step-done";
import { learnStrings } from "./strings";
import type { StagePlace } from "./types";

// Đầu trang của mọi bài trong lộ trình, từ chặng 1 tới 12: đang ở chặng nào, bài mấy, và mở được danh sách bài của chặng ngay tại chỗ.
export function StageBar({ locale, place, className }: { locale: Locale; place: StagePlace; className?: string }) {
  const text = learnStrings(locale).path;
  const [isOpen, setIsOpen] = useState(false);
  const { stage, steps, index } = place;
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-4 text-ui">
        <Link href={stage.href} className="inline-flex min-h-9 min-w-0 items-center gap-1 font-semibold text-primary underline-offset-4 wrap-anywhere hover:underline">
          <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
          {text.stage(stage.number)}: {stage.title}
        </Link>
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger className="-mr-2 inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 font-semibold text-foreground tabular-nums hover:bg-muted">
            <span className="sr-only">{text.stageSteps}: </span>
            {text.step(index + 1, steps.length)}
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-96 p-2">
            <StageSteps locale={locale} place={place} onPick={() => setIsOpen(false)} className="scrollbar-clean max-h-[min(26rem,60dvh)] overflow-y-auto" />
          </PopoverContent>
        </Popover>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
      </div>
    </div>
  );
}

// Danh sách bài của chặng: số bài (xong rồi thì dấu tích), bài đang mở được tô. Danh sách dài thì cuộn sẵn tới bài đang mở.
export function StageSteps({ locale, place, onPick, className }: { locale: Locale; place: StagePlace; onPick?: () => void; className?: string }) {
  const text = learnStrings(locale).path;
  const isDone = useStepDone();
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Ở cột phải thì cả cột cuộn (cùng Mục lục), trong bảng thả xuống thì chính danh sách cuộn. Bài đang mở đã thấy thì để yên.
    const box = list.current?.closest("aside")?.querySelector<HTMLElement>("[data-aside-scroll]") ?? list.current;
    const current = list.current?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (!box || !current || box.scrollHeight <= box.clientHeight) return;
    const view = box.getBoundingClientRect();
    if (current.top < view.top || current.bottom > view.bottom) box.scrollTop += current.top - view.top - box.clientHeight / 3;
  }, []);
  return (
    <ol ref={list} aria-label={text.stageSteps} className={className}>
      {place.steps.map((step, at) => {
        const isCurrent = at === place.index;
        const done = isDone(step);
        return (
          <li key={step.slug}>
            {/* prefetch tắt: bài Pro tính lượt đọc thử theo từng lần mở. */}
            <Link href={step.href} prefetch={false} onClick={onPick} aria-current={isCurrent ? "page" : undefined} className={cn("flex min-h-10 items-start gap-3 rounded-lg px-2 py-2 text-ui leading-snug", isCurrent ? "bg-accent font-semibold text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <span className={cn("grid size-5 shrink-0 place-items-center text-meta tabular-nums", done && "text-primary")}>
                {done ? <Check className="size-4" strokeWidth={2.5} aria-label={text.learned} /> : at + 1}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">{step.title}</span>
              {step.isPro && <span className="shrink-0 pt-0.5 text-meta font-medium text-muted-foreground">Pro</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

// Cột phải từ xl: cùng danh sách đó, luôn mở.
export function StageAside({ locale, place }: { locale: Locale; place: StagePlace }) {
  const text = learnStrings(locale).path;
  return (
    <section>
      <h2 className="text-label text-muted-foreground">{text.stageSteps}</h2>
      <StageSteps locale={locale} place={place} className="mt-2" />
    </section>
  );
}
