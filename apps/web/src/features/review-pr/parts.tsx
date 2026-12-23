"use client";

import { Check, CircleAlert, Copy, X } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { highlightLines } from "./highlight";
import { parseBlocks, type Inline } from "./review-model";
import type { ReviewStrings } from "./strings";
import type { IssueStatus, MarkVerdict, ReviewCategory, Severity } from "./types";

// Mảnh giao diện dùng chung của Review PR. Màu loại lỗi là một ô vuông nhỏ cạnh chữ màu thường (chữ luôn đủ tương phản,
// không thành pill màu khắp nơi: DESIGN.md "mùi AI").
const CATEGORY_SWATCH: Record<ReviewCategory, string> = {
  BUG: "bg-destructive",
  SECURITY: "bg-warning",
  PERFORMANCE: "bg-primary",
  DESIGN: "bg-muted-foreground",
  NIT: "border border-muted-foreground bg-transparent",
};

export function CategoryTag({ category, t, className }: { category: ReviewCategory; t: ReviewStrings; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-tag text-foreground", className)}>
      <span className={cn("size-2 rounded-full", CATEGORY_SWATCH[category])} aria-hidden="true" />
      {t.categories[category]}
    </span>
  );
}

export function CategorySwatch({ category, className }: { category: ReviewCategory; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", CATEGORY_SWATCH[category], className)} aria-hidden="true" />;
}

// Mức độ: ba vạch như LevelMeter (đầy = chặn merge), chữ thường, màu chỉ ở vạch.
const SEVERITY_BARS: Record<Severity, { filled: number; tone: string }> = {
  HIGH: { filled: 3, tone: "bg-destructive" },
  MEDIUM: { filled: 2, tone: "bg-warning" },
  LOW: { filled: 1, tone: "bg-muted-foreground" },
};

export function SeverityLabel({ severity, t, className }: { severity: Severity; t: ReviewStrings; className?: string }) {
  const { filled, tone } = SEVERITY_BARS[severity];
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 text-tag text-foreground", className)}>
      <span className="flex items-end gap-px" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("w-1 rounded-full", i === 0 ? "h-1.5" : i === 1 ? "h-2.5" : "h-3.5", i < filled ? tone : "bg-border-strong")} />
        ))}
      </span>
      {t.severity[severity]}
    </span>
  );
}

const STATUS_STYLE: Record<IssueStatus, { icon: typeof Check; className: string }> = {
  FOUND: { icon: Check, className: "text-success" },
  PARTIAL: { icon: CircleAlert, className: "text-warning" },
  MISSED: { icon: X, className: "text-destructive" },
};

export function StatusLabel({ status, t }: { status: IssueStatus; t: ReviewStrings }) {
  const { icon: Icon, className } = STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1 text-ui font-semibold", className)}>
      <Icon className="size-4" aria-hidden="true" />
      {t.status[status]}
    </span>
  );
}

const VERDICT_STYLE: Record<MarkVerdict, string> = {
  HIT: "text-success",
  PARTIAL: "text-warning",
  DUPLICATE: "text-muted-foreground",
  FALSE_POSITIVE: "text-destructive",
  NIT: "text-muted-foreground",
};

export function VerdictLabel({ verdict, t }: { verdict: MarkVerdict; t: ReviewStrings }) {
  return <span className={cn("text-meta font-semibold", VERDICT_STYLE[verdict])}>{t.verdict[verdict]}</span>;
}

function InlineText({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.kind === "code" ? (
          <code key={i} className="rounded-md bg-muted px-1 py-0.5 font-mono text-[0.84em] [font-variant-ligatures:none] [overflow-wrap:anywhere]">
            {part.text}
          </code>
        ) : part.kind === "strong" ? (
          <strong key={i} className="font-semibold text-foreground">
            {part.text}
          </strong>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

// Mô tả PR (14/22) và lời giải (16/26 như thân đáp án, DESIGN.md): đoạn văn và gạch đầu dòng.
export function RichText({ text, size = "lead", className }: { text: string; size?: "lead" | "desc"; className?: string }) {
  return (
    <div className={cn("space-y-3 text-foreground/85", size === "lead" ? "text-lead" : "text-desc", className)}>
      {parseBlocks(text).map((block, i) =>
        block.kind === "p" ? (
          <p key={i}>
            <InlineText parts={block.inline} />
          </p>
        ) : (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">
            {block.items.map((item, j) => (
              <li key={j}>
                <InlineText parts={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

// Cửa sổ code (DESIGN.md: thanh trên ba chấm nhạt, tên file, nút Chép) cho bản sửa sau khi chấm.
export function CodeWindow({ code, file, language, t }: { code: string; file: string; language: string; t: ReviewStrings }) {
  const { isCopied: copied, copy } = useCopy();
  const lines = code.split("\n");
  const tokens = highlightLines(lines, language);
  return (
    <figure className="overflow-clip rounded-2xl border border-border bg-card">
      <figcaption className="flex h-9 items-center gap-3 border-b border-border px-3">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-border-strong" />
          ))}
        </span>
        <span className="min-w-0 truncate font-mono text-meta text-muted-foreground">{file.split("/").pop()}</span>
        <button type="button" onClick={() => copy(code)} className="ml-auto inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? t.copied : t.copy}
        </button>
      </figcaption>
      <pre className="diff-code overflow-x-auto px-4 py-3 font-mono text-meta leading-5">
        <code>
          {tokens.map((line, i) => (
            <span key={i} className="block min-h-5">
              {line.map((token, j) => (
                <span key={j} className={token.className}>
                  {token.text}
                </span>
              ))}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}

// Ngưỡng lg (1024px): composer nằm ngay dưới dòng như GitHub; nhỏ hơn thì là bottom sheet.
export function useIsDesktop() {
  const [isDesktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isDesktop;
}
