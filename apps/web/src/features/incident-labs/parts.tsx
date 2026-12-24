"use client";

import { Check, Copy } from "lucide-react";
import { Fragment } from "react";
import { highlightLines } from "@/features/review-pr/highlight";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { collapseDiff, lineDiff } from "./console-model";
import { parseMarkdown, type Inline } from "./markdown";
import type { IncidentStrings } from "./strings";
import type { Severity } from "./types";

// Mức độ sự cố: ô vuông nhỏ chữ đậm (không pill), SEV1 đỏ, SEV2 cam, SEV3 trung tính; kèm chữ nên không chỉ dựa vào màu.
const SEVERITY_TONE: Record<Severity, string> = {
  SEV1: "bg-destructive/12 text-destructive",
  SEV2: "bg-warning-bg text-warning",
  SEV3: "bg-muted text-muted-foreground",
};

export function SeverityTag({ severity, t, className }: { severity: Severity; t: IncidentStrings; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-md px-2 font-mono text-tag font-semibold tabular-nums", SEVERITY_TONE[severity], className)} title={t.severityHint[severity]}>
      {t.severity[severity]}
    </span>
  );
}

export function InlineText({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((inline, i) =>
        inline.kind === "code" ? (
          <code key={i} className="rounded-md bg-muted px-1 py-0.5 font-mono text-[0.84em] text-foreground">
            {inline.value}
          </code>
        ) : inline.kind === "strong" ? (
          <strong key={i} className="font-semibold text-foreground">
            {inline.value}
          </strong>
        ) : inline.kind === "em" ? (
          <em key={i}>{inline.value}</em>
        ) : (
          <Fragment key={i}>{inline.value}</Fragment>
        ),
      )}
    </>
  );
}

// Cửa sổ code như khối code trong bài (DESIGN.md): ba chấm, tên file / ngôn ngữ, nút Chép.
export function CodeWindow({ code, title, language, t, children }: { code: string; title: string; language: string; t: IncidentStrings; children?: React.ReactNode }) {
  const { isCopied, copy } = useCopy();
  return (
    <figure className="min-w-0 overflow-clip rounded-2xl border border-border bg-card">
      <figcaption className="flex h-9 items-center gap-3 border-b border-border px-3">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-border-strong" />
          ))}
        </span>
        <span className="min-w-0 truncate font-mono text-meta text-muted-foreground">{title}</span>
        <button type="button" onClick={() => copy(code)} className="ml-auto inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
          {isCopied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {isCopied ? t.copied : t.copy}
        </button>
      </figcaption>
      {children ?? (
        <pre className="diff-code overflow-x-auto px-4 py-3 font-mono text-meta leading-5">
          <code>
            {highlightLines(code.split("\n"), language).map((line, i) => (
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
      )}
    </figure>
  );
}

// Postmortem (Markdown gọn từ API, markdown.ts) dựng thẳng thành React: tiêu đề, đoạn, danh sách, bảng, khối code.
export function MarkdownView({ text, t }: { text: string; t: IncidentStrings }) {
  const blocks = parseMarkdown(text);
  return (
    <div className="max-w-[72ch] text-lead text-foreground/85">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "h2":
            return (
              <h3 key={i} className="mt-8 mb-3 text-subhead text-foreground first:mt-0">
                {block.text}
              </h3>
            );
          case "h3":
            return (
              <h4 key={i} className="mt-6 mb-2 text-item text-foreground">
                {block.text}
              </h4>
            );
          case "p":
            return (
              <p key={i} className="mt-3">
                <InlineText inlines={block.inlines} />
              </p>
            );
          case "ul":
          case "ol": {
            const List = block.kind === "ul" ? "ul" : "ol";
            return (
              <List key={i} className={cn("mt-3 space-y-1.5 pl-6", block.kind === "ul" ? "list-disc" : "list-decimal")}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <InlineText inlines={item} />
                  </li>
                ))}
              </List>
            );
          }
          case "table":
            return (
              <div key={i} className="mt-4 overflow-x-auto border border-border">
                <table className="w-full text-desc">
                  <thead className="bg-muted">
                    <tr>
                      {block.head.map((cell, j) => (
                        <th key={j} className="px-3 py-2 text-left text-label text-muted-foreground">
                          <InlineText inlines={cell} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, j) => (
                      <tr key={j} className="border-t border-border align-top">
                        {row.map((cell, k) => (
                          <td key={k} className={cn("px-3 py-2", k === 0 && "whitespace-nowrap font-mono text-meta text-muted-foreground tabular-nums")}>
                            <InlineText inlines={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return (
              <div key={i} className="mt-4 max-w-none">
                <CodeWindow code={block.code} title={(block.lang || "text").toUpperCase()} language={block.lang} t={t} />
              </div>
            );
        }
      })}
    </div>
  );
}

// Bản sửa mẫu so với code ban đầu: dòng thêm nền xanh nhạt, dòng bỏ nền đỏ nhạt, đoạn không đổi gập lại.
export function SolutionDiff({ before, after, path, t }: { before: string | null; after: string; path: string; t: IncidentStrings }) {
  const name = path.split("/").pop() ?? path;
  if (before === null) return <CodeWindow code={after} title={name} language="java" t={t} />;
  const rows = lineDiff(before, after);
  const tokens = highlightLines(rows.map((row) => row.text), "java");
  const chunks = collapseDiff(rows);
  // Chỉ số dòng (trong rows) của từng đoạn, tính trước khi vẽ.
  const starts: number[] = [];
  chunks.reduce((at, chunk) => {
    starts.push(at);
    return at + (chunk.kind === "gap" ? chunk.count : chunk.rows.length);
  }, 0);
  return (
    <CodeWindow code={after} title={name} language="java" t={t}>
      <div className="diff-code overflow-x-auto py-2 font-mono text-meta leading-5">
        <table className="w-full border-collapse">
          <tbody>
            {chunks.map((chunk, c) => {
              if (chunk.kind === "gap") {
                return (
                  <tr key={c}>
                    <td colSpan={3} className="bg-muted/60 px-4 py-1 font-sans text-meta text-muted-foreground">
                      {t.unchanged(chunk.count)}
                    </td>
                  </tr>
                );
              }
              return chunk.rows.map((row, r) => {
                const at = starts[c] + r;
                return (
                  <tr key={`${c}-${at}`} className={row.kind === "add" ? "bg-diff-add" : row.kind === "del" ? "bg-diff-del" : undefined}>
                    <td className="w-10 px-2 text-right text-muted-foreground/70 tabular-nums select-none">{row.newLine ?? ""}</td>
                    <td className={cn("w-4 text-center select-none", row.kind === "add" ? "text-diff-add-fg" : "text-diff-del-fg")} aria-hidden="true">
                      {row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""}
                    </td>
                    <td className="pr-4 whitespace-pre">
                      <span className="sr-only">{row.kind === "add" ? "+ " : row.kind === "del" ? "- " : ""}</span>
                      {tokens[at].map((token, j) => (
                        <span key={j} className={token.className}>
                          {token.text}
                        </span>
                      ))}
                    </td>
                  </tr>
                );
              });
            })}
          </tbody>
        </table>
      </div>
    </CodeWindow>
  );
}

export const levelKey = (level: string) => level.toLowerCase() as "junior" | "mid" | "senior";
export const pickText = (text: { vi: string; en: string }, locale: Locale) => text[locale] || text.vi;
