"use client";

import { useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AnswerHtml } from "./answer-html";
import type { Locale } from "@/lib/i18n";
import { loadAnswers, type Answer, type QuestionCard } from "./deck";

// Phần dùng chung của Ôn lại và Phỏng vấn thử: đáp án tải theo chủ đề, nhóm nút chọn một, ô chọn.

// Đáp án của câu: undefined = đang tải, null = câu không có đáp án.
export function useAnswer(locale: Locale, card: QuestionCard | undefined): Answer | null | undefined {
  const [answers, setAnswers] = useState<{ slug: string; map: Record<string, Answer> } | null>(null);
  const slug = card?.topic;
  useEffect(() => {
    if (!slug) return;
    let isCancelled = false;
    loadAnswers(locale, slug).then((map) => {
      if (!isCancelled) setAnswers({ slug, map });
    });
    return () => {
      isCancelled = true;
    };
  }, [locale, slug]);
  if (!card || answers?.slug !== card.topic) return undefined;
  return answers.map[card.id] ?? null;
}

// Tải trước đáp án của thẻ kế tiếp để lật là thấy ngay.
export function usePrefetchAnswer(locale: Locale, card: QuestionCard | undefined) {
  const slug = card?.topic;
  useEffect(() => {
    if (slug) void loadAnswers(locale, slug);
  }, [locale, slug]);
}

export function AnswerBody({ answer, loadingLabel, emptyLabel, shortLabel, tipsLabel }: { answer: Answer | null | undefined; loadingLabel: string; emptyLabel: string; shortLabel: string; tipsLabel?: string }) {
  if (answer === undefined) return <p className="text-[15px] text-muted-foreground">{loadingLabel}</p>;
  if (!answer || (!answer.short && !answer.details)) return <p className="text-[15px] text-muted-foreground">{emptyLabel}</p>;
  return <AnswerHtml answer={answer} labels={{ short: shortLabel, tips: tipsLabel }} />;
}

// Nhóm nút chọn một (loại thẻ, cấp độ): một khối viền vuông liền, mục đang chọn tô màu nhấn, không phải dãy pill.
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex max-w-full overflow-x-auto border border-border-strong bg-card p-0.5 [scrollbar-width:none]", className)}>
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 shrink-0 cursor-pointer px-3 text-[14px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-item-hover hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function FilterSelect({ label, prefix, value, options, onChange, className }: { label: string; prefix?: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("w-full sm:w-56", className)}>
        {prefix && <span className="mr-1 shrink-0 text-muted-foreground">{prefix}:</span>}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// Bỏ qua phím tắt khi người dùng đang gõ trong ô nhập hoặc đang mở menu.
export function isTypingTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu]"));
}
