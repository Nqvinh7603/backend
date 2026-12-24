"use client";

import { Check, CircleAlert, LoaderCircle, Play, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { QuizText } from "@/features/interview/quiz-text";
import { cn } from "@/lib/utils";
import { workspaceStrings } from "./strings";
import type { RunRecord } from "./workspace-state";

// Mảnh nhỏ dùng chung trong khung làm bài: chip chọn case, lưới dữ liệu, lịch sử chạy, khối chữ đơn cách.

export function CaseChips({ count, active, onSelect, label, extra }: { count: number; active: number; onSelect: (index: number) => void; label: (index: number) => string; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          aria-pressed={active === index}
          onClick={() => onSelect(index)}
          className={cn(
            "inline-flex h-8 items-center rounded-lg border px-3 text-ui transition-colors",
            active === index ? "border-primary bg-primary-light font-semibold text-primary" : "border-border text-muted-foreground hover:bg-item-hover hover:text-foreground",
          )}
        >
          {label(index)}
        </button>
      ))}
      {extra}
    </div>
  );
}

export function MonoBlock({ label, value, empty, tone }: { label: string; value: string | null | undefined; empty: string; tone?: "error" }) {
  return (
    <div className="min-w-0">
      <p className="text-label text-muted-foreground">{label}</p>
      <pre className={cn("mt-1 max-h-60 overflow-auto rounded-lg bg-muted px-3 py-2 font-mono text-desc whitespace-pre", tone === "error" ? "text-destructive" : "text-foreground")}>
        {value ? value : <span className="text-muted-foreground">{empty}</span>}
      </pre>
    </div>
  );
}

type Grid = { columns: string[]; rows: (string | null)[][] };

// Lưới dữ liệu (bảng mẫu, kết quả SQL). `marks[i]` = dòng i lệch: tô nền và thêm vạch trái màu theo `tone`.
export function DataGrid({
  grid,
  marks,
  tone = "error",
  nullLabel,
  emptyLabel,
  maxHeight = "max-h-72",
  caption,
}: {
  grid: Grid;
  marks?: boolean[];
  tone?: "error" | "warning";
  nullLabel: string;
  emptyLabel?: string;
  maxHeight?: string;
  caption?: string;
}) {
  if (!grid.rows.length && emptyLabel) return <p className="rounded-xl border border-border px-3 py-2.5 text-ui text-muted-foreground">{emptyLabel}</p>;
  return (
    <div className={cn("overflow-auto rounded-xl border border-border bg-card", maxHeight)}>
      <table className="w-full border-collapse font-mono text-desc">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="sticky top-0 z-[1] bg-muted-solid">
          <tr>
            {grid.columns.map((column, index) => (
              <th key={index} scope="col" className="border-b border-border px-3 py-1.5 text-left font-semibold whitespace-nowrap text-foreground">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row, rowIndex) => {
            const off = marks?.[rowIndex];
            return (
              <tr
                key={rowIndex}
                className={cn("border-b border-border last:border-b-0", off && (tone === "error" ? "bg-destructive/8 shadow-[inset_3px_0_0_var(--destructive)]" : "bg-warning-bg shadow-[inset_3px_0_0_var(--warning)]"))}
              >
                {row.map((cell, index) => (
                  <td key={index} className={cn("px-3 py-1 align-top whitespace-nowrap", cell === null ? "text-muted-foreground italic" : "text-foreground")}>
                    {cell === null ? nullLabel : cell}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function VerdictLine({ tone, title, detail }: { tone: "pass" | "fail" | "neutral"; title: string; detail?: ReactNode }) {
  const Icon = tone === "pass" ? Check : tone === "fail" ? X : CircleAlert;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <p className={cn("inline-flex items-center gap-1.5 text-item", tone === "pass" ? "text-success" : tone === "fail" ? "text-destructive" : "text-foreground")}>
        <Icon className="size-4 self-center" strokeWidth={3} aria-hidden="true" />
        {title}
      </p>
      {detail && <p className="text-meta text-muted-foreground tabular-nums">{detail}</p>}
    </div>
  );
}

// Vì sao sai, ngay dưới phán quyết: bài SQL (sai kiểu gì) và test ẩn của bài Java (test đó thử gì). `code` trong backtick.
export function WhyWrong({ title, why, className }: { title: string; why: string; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-destructive px-3 py-2.5", className)} data-why-wrong>
      <p className="text-meta font-semibold text-destructive">{title}</p>
      <p className="mt-0.5 max-w-prose text-desc text-pretty wrap-anywhere text-foreground">
        <QuizText text={why} />
      </p>
    </div>
  );
}

export function RunHistory({ locale, runs, summary }: { locale: Locale; runs: RunRecord[]; summary?: ReactNode }) {
  const text = workspaceStrings(locale);
  const time = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return (
    <div>
      {summary}
      <p className={cn("text-desc text-muted-foreground", summary && "mt-5")}>{text.submissionsNote}</p>
      {runs.length === 0 ? (
        <p className="mt-3 border-y border-border py-4 text-ui text-muted-foreground">{text.submissionsEmpty}</p>
      ) : (
        <ol className="mt-3 divide-y divide-border border-y border-border">
          {runs.map((run) => {
            const good = run.status === "accepted" || run.status === "passed";
            return (
              <li key={run.at} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 py-2.5">
                <span className={cn("flex", good ? "text-success" : "text-destructive")} aria-hidden="true">
                  {good ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className={cn("text-ui font-semibold", good ? "text-success" : "text-destructive")}>{text.status[run.status]}</span>
                  <span className="ml-2 text-meta text-muted-foreground">{text.runKind[run.mode]}</span>
                  {run.note && <span className="block truncate text-meta text-muted-foreground">{run.note}</span>}
                </span>
                <span className="text-right text-meta text-muted-foreground tabular-nums">
                  {run.total !== undefined && run.passed !== undefined && <span className="block">{text.passedOf(run.passed, run.total)}</span>}
                  <span className="block">
                    {time.format(run.at)}
                    {run.ms !== undefined && `, ${text.ms(run.ms)}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// Chạy / Nộp bài ở góc phải dưới console: cùng cao h-9, biểu tượng quay khi đang chạy, khoá khi chưa chạy được.
export function RunButtons({
  locale,
  busy,
  disabled,
  submitDisabled,
  onRun,
  onSubmit,
}: {
  locale: Locale;
  busy: "RUN" | "SUBMIT" | null;
  disabled: boolean;
  submitDisabled?: boolean;
  onRun: () => void;
  onSubmit: () => void;
}) {
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={onRun} disabled={disabled} aria-busy={busy === "RUN"} aria-keyshortcuts="Control+Enter Meta+Enter">
        {busy === "RUN" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Play />}
        {locale === "vi" ? "Chạy" : "Run"}
      </Button>
      <Button type="button" size="sm" onClick={onSubmit} disabled={disabled || submitDisabled} aria-busy={busy === "SUBMIT"} aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter">
        {busy === "SUBMIT" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}
        {locale === "vi" ? "Nộp bài" : "Submit"}
      </Button>
    </>
  );
}
