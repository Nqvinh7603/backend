"use client";

import { Fragment, useEffect, useState } from "react";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AnswerHtml } from "./answer-html";
import type { Locale } from "@/lib/i18n";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { MaxLockPanel } from "@/features/pro/max-lock-panel";
import { ProtectedAnswer } from "@/features/pro/protected-answer";
import { loadAnswers, loadProAnswer, type Answer, type ProAnswerResult, type QuestionCard } from "./deck";

// Phần dùng chung của Ôn lại và Phỏng vấn thử: đáp án tải theo chủ đề, nhóm nút chọn một, ô chọn.

// Đáp án của câu: undefined = đang tải, null = câu không có đáp án, "locked" = câu pro mà chưa có Pro,
// "limit" = hết lượt câu pro hôm nay. Câu free lấy từ JSON chủ đề (chỉ có câu free); câu pro tải từng câu (sau cổng Pro).
export type CardAnswer = ProAnswerResult | undefined;

export function useAnswer(locale: Locale, card: QuestionCard | undefined, canReadPro: boolean, inMock = false): CardAnswer {
  const [answers, setAnswers] = useState<{ slug: string; map: Record<string, Answer> } | null>(null);
  const [pro, setPro] = useState<{ id: string; result: ProAnswerResult } | null>(null);
  const slug = card?.topic;
  const isPro = card?.access === "pro";
  useEffect(() => {
    if (!slug || isPro) return;
    let isCancelled = false;
    loadAnswers(locale, slug).then((map) => {
      if (!isCancelled) setAnswers({ slug, map });
    });
    return () => {
      isCancelled = true;
    };
  }, [locale, slug, isPro]);
  useEffect(() => {
    if (!card || !isPro || !canReadPro) return;
    let isCancelled = false;
    loadProAnswer(locale, card, inMock).then((result) => {
      if (!isCancelled) setPro({ id: card.id, result });
    });
    return () => {
      isCancelled = true;
    };
  }, [locale, card, isPro, canReadPro, inMock]);
  if (!card) return undefined;
  if (isPro) {
    if (!canReadPro) return card.max ? "max" : "locked";
    return pro?.id === card.id ? pro.result : undefined;
  }
  if (answers?.slug !== card.topic) return undefined;
  return answers.map[card.id] ?? null;
}

// Tải trước đáp án của thẻ kế tiếp để lật là thấy ngay; chỉ câu free (câu pro tính vào hạn mức, chỉ tải khi mở thật).
export function usePrefetchAnswer(locale: Locale, card: QuestionCard | undefined) {
  const slug = card?.access === "free" ? card.topic : undefined;
  useEffect(() => {
    if (slug) void loadAnswers(locale, slug);
  }, [locale, slug]);
}

export function AnswerBody({ locale, answer, isPro, loadingLabel, emptyLabel, limitLabel, shortLabel, tipsLabel, followUpsLabel, lockVariant = "review" }: { locale: Locale; answer: CardAnswer; isPro?: boolean; loadingLabel: string; emptyLabel: string; limitLabel: string; shortLabel: string; tipsLabel?: string; followUpsLabel?: string; lockVariant?: "review" | "mock" }) {
  if (answer === undefined) return <AnswerSkeleton label={loadingLabel} />;
  // Thẻ Pro giữa một bộ thẻ: người dùng không tự mở câu Pro này, nên bảng mời đi qua trần (proactive).
  if (answer === "locked") return <ProLockPanel locale={locale} variant={lockVariant} proactive />;
  if (answer === "max") return <MaxLockPanel locale={locale} compact />;
  if (answer === "limit") return <p className="text-ui text-muted-foreground">{limitLabel}</p>;
  if (!answer || (!answer.short && !answer.details)) return <p className="text-ui text-muted-foreground">{emptyLabel}</p>;
  const body = <AnswerHtml answer={answer} labels={{ short: shortLabel, tips: tipsLabel, followUps: followUpsLabel }} />;
  return isPro ? <ProtectedAnswer locale={locale}>{body}</ProtectedAnswer> : body;
}

// Nhóm nút chọn một (loại thẻ, cấp độ): một khung trắng bo góc, mục đang chọn tô màu nhấn.
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex max-w-full gap-0.5 overflow-x-auto rounded-xl border border-border bg-card p-1 shadow-card [scrollbar-width:none]", className)}>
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
              "h-9 shrink-0 cursor-pointer rounded-lg px-3 text-ui font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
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

export function FilterSelect({ label, prefix, value, options, onChange, className }: { label: string; prefix?: string; value: string; options: { value: string; label: string; isExtended?: boolean }[]; onChange: (value: string) => void; className?: string }) {
  // Các chủ đề mở rộng đứng cuối danh sách, sau một đường kẻ.
  const firstExtended = options.find((option) => option.isExtended);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("w-full sm:w-56", className)}>
        {prefix && <span className="mr-1 shrink-0 text-muted-foreground">{prefix}:</span>}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <Fragment key={option.value}>
            {option === firstExtended && <SelectSeparator />}
            <SelectItem value={option.value}>{option.label}</SelectItem>
          </Fragment>
        ))}
      </SelectContent>
    </Select>
  );
}

// Bỏ qua phím tắt khi người dùng đang gõ trong ô nhập hoặc đang mở menu.
export function isTypingTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu]"));
}

// Đáp án đang tải: ba dòng khung chờ thay cho chữ "Đang tải…" (cùng nhịp dòng đoạn văn, không spinner).
function AnswerSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-2.5 py-1">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}
