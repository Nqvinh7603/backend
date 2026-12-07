"use client";

import { FileCode2, Pencil, Plus, Trash2 } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { highlightLines } from "./highlight";
import { CategoryTag, StatusLabel, VerdictLabel } from "./parts";
import { issueLines, isMarked, marksEndingAt, targetKey, type LineTarget } from "./review-model";
import type { ReviewStrings } from "./strings";
import type { DiffLine, GradedIssue, GradedReview, Mark, ReviewFile } from "./types";

export function lineId(file: string, line: number) {
  return `L-${file.replace(/[^A-Za-z0-9]/g, "-")}-${line}`;
}

type Props = {
  file: ReviewFile;
  t: ReviewStrings;
  locale: Locale;
  marks: Mark[];
  selection: { file: string; from: number; to: number } | null;
  // Dòng giữ tabIndex 0 (roving tabindex: Tab vào diff một lần, j/k hay ↑/↓ để đi).
  tabStop: LineTarget | null;
  result: GradedReview | null;
  flash: string | null;
  composer: ReactNode;
  onLineClick: (target: LineTarget, extend: boolean) => void;
  registerLine: (key: string, element: HTMLButtonElement | null) => void;
  onEdit: (mark: Mark) => void;
  onRemove: (mark: Mark) => void;
  onShowIssue: (issue: GradedIssue) => void;
};

// Một file của PR dạng unified diff như GitHub: số dòng cũ / mới, dấu +/−, code tô màu. Bảng cuộn ngang trong khung của nó
// (trang không bao giờ cuộn ngang ở 375px); nhận xét nằm ngay dưới dòng cuối của khoảng được chọn, dính mép trái khung.
export function DiffView({ file, t, locale, marks, selection, tabStop, result, flash, composer, onLineClick, registerLine, onEdit, onRemove, onShowIssue }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => file.lines.filter((l) => l.kind !== "GAP"), [file.lines]);
  const tokens = useMemo(() => highlightLines(visible.map((l) => l.text), file.language), [visible, file.language]);
  const tokenOf = new Map<DiffLine, (typeof tokens)[number]>(visible.map((l, i) => [l, tokens[i]]));
  const flagged = useMemo(() => issueLines(result, file.path), [result, file.path]);
  const isReadOnly = result !== null;

  // Bề ngang khung cuộn → biến CSS: khối nhận xét rộng đúng phần nhìn thấy, không trôi theo code dài.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => element.style.setProperty("--diff-viewport", `${element.clientWidth}px`));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const directory = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
  const name = file.path.slice(directory.length);

  return (
    <section className="border border-border bg-card" aria-label={file.path}>
      <header className="flex min-h-10 items-center gap-2 border-b border-border bg-muted/60 px-3 py-2">
        <FileCode2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate font-mono text-meta" title={file.path}>
          <span className="text-muted-foreground">{directory}</span>
          <span className="font-semibold text-foreground">{name}</span>
        </p>
        {file.added && <span className="hidden border border-border px-1.5 text-tag text-muted-foreground sm:inline">{t.newFile}</span>}
        <span className="shrink-0 font-mono text-meta tabular-nums">
          <span className="text-diff-add-fg">+{file.additions}</span> <span className="text-diff-del-fg">−{file.deletions}</span>
        </span>
      </header>
      <div ref={scroller} className="diff-code overflow-x-auto">
        <table className="w-full min-w-max border-collapse font-mono text-meta leading-5">
          <tbody>
            {file.lines.map((line, index) => {
              if (line.kind === "GAP") {
                return (
                  <tr key={`gap-${index}`} className="bg-muted/60 text-muted-foreground">
                    <td colSpan={4} className="px-3 py-1 font-sans">
                      <span className="sticky left-3">⋯ {t.hiddenLines(line.skipped ?? 0)}</span>
                    </td>
                  </tr>
                );
              }
              const target = line.newLine != null && line.kind !== "DEL" ? { file: file.path, line: line.newLine } : null;
              const key = target ? targetKey(target) : `del-${index}`;
              const isSelected = Boolean(target && selection && selection.file === file.path && target.line >= selection.from && target.line <= selection.to);
              const hasMark = Boolean(target && isMarked(marks, file.path, target.line));
              const isFlagged = Boolean(target && flagged.has(target.line));
              const lineTokens = tokenOf.get(line) ?? [{ text: line.text, className: "" }];
              const code = (
                <>
                  {lineTokens.map((token, j) => (
                    <span key={j} className={token.className}>
                      {token.text}
                    </span>
                  ))}
                  {line.text === "" && " "}
                </>
              );
              const bubbles = target ? <LineBubbles file={file.path} line={target.line} t={t} locale={locale} marks={marks} result={result} onEdit={onEdit} onRemove={onRemove} onShowIssue={onShowIssue} /> : null;
              const showComposer = Boolean(composer && target && selection && selection.file === file.path && selection.to === target.line);
              return (
                <Fragment key={key}>
                  <tr
                    id={target ? lineId(file.path, target.line) : undefined}
                    className={cn(
                      "group scroll-mt-28 transition-colors duration-150 motion-reduce:transition-none",
                      line.kind === "ADD" && "bg-diff-add",
                      line.kind === "DEL" && "bg-diff-del",
                      isFlagged && "bg-diff-flag",
                      isSelected && "bg-diff-selected",
                      flash === key && "bg-diff-flash",
                    )}
                  >
                    <td className="w-10 select-none px-2 text-right align-top text-muted-foreground tabular-nums">{line.oldLine ?? ""}</td>
                    <td className="relative w-10 select-none px-2 text-right align-top text-muted-foreground tabular-nums">
                      {target?.line ?? ""}
                      {target && !isReadOnly && (
                        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0.5 my-auto grid size-5 place-items-center bg-primary text-primary-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
                          <Plus className="size-3.5" />
                        </span>
                      )}
                    </td>
                    <td className={cn("w-5 select-none text-center align-top", line.kind === "ADD" ? "text-diff-add-fg" : line.kind === "DEL" ? "text-diff-del-fg" : "text-muted-foreground")} aria-hidden="true">
                      {line.kind === "ADD" ? "+" : line.kind === "DEL" ? "−" : ""}
                    </td>
                    <td className={cn("p-0 align-top", (hasMark || isFlagged) && "shadow-[inset_2px_0_0_var(--primary)]")}>
                      {target && !isReadOnly ? (
                        <button
                          type="button"
                          ref={(element) => registerLine(key, element)}
                          tabIndex={tabStop && targetKey(tabStop) === key ? 0 : -1}
                          aria-label={t.lineLabel(target.line, line.text)}
                          aria-pressed={isSelected}
                          onClick={(event) => onLineClick(target, event.shiftKey)}
                          className="block w-full cursor-pointer whitespace-pre px-3 text-left text-foreground outline-none group-hover:bg-diff-hover focus-visible:bg-diff-hover focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]"
                        >
                          {code}
                        </button>
                      ) : (
                        <span className={cn("block whitespace-pre px-3", line.kind === "DEL" ? "text-foreground/80" : "text-foreground")}>{code}</span>
                      )}
                    </td>
                  </tr>
                  {(bubbles || showComposer) && (
                    <tr>
                      <td colSpan={4} className="border-y border-border bg-background p-0 font-sans">
                        <div className="sticky left-0 w-[var(--diff-viewport,100%)] max-w-full">
                          {bubbles}
                          {showComposer && composer}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// Nhận xét dưới một dòng: của người học (sửa / xoá khi đang review; kèm kết luận sau khi chấm) và, sau khi chấm, lỗi thật
// kết thúc ở dòng này (một khối "SteelReed" như review comment trên GitHub).
function LineBubbles({ file, line, t, locale, marks, result, onEdit, onRemove, onShowIssue }: { file: string; line: number; t: ReviewStrings; locale: Locale; marks: Mark[]; result: GradedReview | null; onEdit: (m: Mark) => void; onRemove: (m: Mark) => void; onShowIssue: (issue: GradedIssue) => void }) {
  const mine = marksEndingAt(marks, file, line);
  const issues = (result?.issues ?? []).filter((issue) => issue.locations.some((l) => l.file === file && l.to === line));
  if (!mine.length && !issues.length) return null;
  return (
    <div className="divide-y divide-border">
      {mine.map((mark) => {
        const verdict = result?.marks.find((m) => m.index === marks.indexOf(mark))?.verdict;
        return (
          <div key={mark.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-2.5">
            <CategoryTag category={mark.category} t={t} />
            <div className="min-w-0 flex-1">
              <p className="text-meta text-muted-foreground">{t.lineRange(mark.from, mark.to)}</p>
              {mark.note.trim() && <p className="mt-0.5 text-desc whitespace-pre-wrap text-foreground">{mark.note}</p>}
            </div>
            {verdict ? (
              <VerdictLabel verdict={verdict} t={t} />
            ) : (
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => onEdit(mark)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
                  <Pencil className="size-3.5" aria-hidden="true" />
                  {t.edit}
                </button>
                <button type="button" onClick={() => onRemove(mark)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  {t.remove}
                </button>
              </div>
            )}
          </div>
        );
      })}
      {issues.map((issue) => (
        <div key={issue.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-card px-3 py-2.5">
          <span className="text-meta font-semibold text-foreground">{t.reviewer}</span>
          <StatusLabel status={issue.status} t={t} />
          <CategoryTag category={issue.category} t={t} />
          <button type="button" onClick={() => onShowIssue(issue)} className="min-w-0 cursor-pointer text-left text-desc font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {issue.title[locale]}
          </button>
        </div>
      ))}
    </div>
  );
}

