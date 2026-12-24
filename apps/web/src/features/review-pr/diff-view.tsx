"use client";

import { ChevronDown, ChevronRight, FileCode2, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { highlightLines, type Token } from "./highlight";
import { CategoryTag, CodeWindow, RichText, SeverityLabel, StatusLabel, VerdictLabel } from "./parts";
import { falseAlarm, issueElsewhere, issueLines, issuesEndingAt, isMarked, marksEndingAt, splitRows, targetKey, type DiffMode, type LineTarget } from "./review-model";
import type { ReviewStrings } from "./strings";
import type { DiffLine, GradedIssue, GradedReview, Mark, ReviewFile } from "./types";

export function lineId(file: string, line: number) {
  return `L-${file.replace(/[^A-Za-z0-9]/g, "-")}-${line}`;
}

export function fileId(file: string) {
  return `F-${file.replace(/[^A-Za-z0-9]/g, "-")}`;
}

export function inlineIssueId(issueId: string) {
  return `inline-issue-${issueId}`;
}

type Props = {
  file: ReviewFile;
  t: ReviewStrings;
  locale: Locale;
  mode: DiffMode;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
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
  onOpenIssue: (issue: GradedIssue) => void;
};

type RowContext = Omit<Props, "file" | "mode" | "isCollapsed" | "onToggleCollapsed"> & { path: string; flagged: Set<number>; tokenOf: Map<DiffLine, Token[]> };

// Một file của PR như GitHub: Unified (số dòng cũ / mới, dấu +/−) hoặc Split (bản cũ trái, bản mới phải; chỉ từ lg, dòng
// dài xuống dòng). Code tô màu. Unified cuộn ngang trong khung của nó (trang không bao giờ cuộn ngang ở 390px). Nhận xét
// của người học và, sau khi chấm, nhận xét "Senior review" của từng lỗi nằm ngay dưới dòng cuối của khoảng đó.
export function DiffView(props: Props) {
  const { file, t, mode, isCollapsed, onToggleCollapsed, result } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => file.lines.filter((l) => l.kind !== "GAP"), [file.lines]);
  const tokens = useMemo(() => highlightLines(visible.map((l) => l.text), file.language), [visible, file.language]);
  const tokenOf = useMemo(() => new Map<DiffLine, Token[]>(visible.map((l, i) => [l, tokens[i]])), [visible, tokens]);
  const flagged = useMemo(() => issueLines(result, file.path), [result, file.path]);
  const rows = useMemo(() => (mode === "split" ? splitRows(file.lines) : null), [mode, file.lines]);

  // Bề ngang khung cuộn → biến CSS: khối nhận xét rộng đúng phần nhìn thấy, không trôi theo code dài.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => element.style.setProperty("--diff-viewport", `${element.clientWidth}px`));
    observer.observe(element);
    return () => observer.disconnect();
  }, [isCollapsed]);

  const directory = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
  const name = file.path.slice(directory.length);
  const context: RowContext = { ...props, path: file.path, flagged, tokenOf };

  return (
    <section id={fileId(file.path)} className="scroll-mt-20 overflow-clip rounded-2xl border border-border bg-card" aria-label={file.path}>
      <header className={cn("sticky top-14 z-10 flex min-h-10 items-center gap-2 bg-muted-solid px-2 py-1.5", !isCollapsed && "border-b border-border")}>
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? t.expandFile : t.collapseFile}
          className="rounded-lg grid size-7 shrink-0 cursor-pointer place-items-center text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none"
        >
          {isCollapsed ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
        </button>
        <FileCode2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate font-mono text-meta" title={file.path}>
          <span className="text-muted-foreground">{directory}</span>
          <span className="font-semibold text-foreground">{name}</span>
        </p>
        {file.added && <span className="hidden rounded-md border border-border px-1.5 text-tag text-muted-foreground sm:inline">{t.newFile}</span>}
        <span className="shrink-0 pr-1 font-mono text-meta tabular-nums">
          <span className="text-diff-add-fg">+{file.additions}</span> <span className="text-diff-del-fg">−{file.deletions}</span>
        </span>
      </header>
      {!isCollapsed && (
        <div ref={scroller} className={cn("diff-code", mode === "unified" && "overflow-x-auto")}>
          {rows ? (
            <table className="w-full table-fixed border-collapse font-mono text-meta leading-5">
              <colgroup>
                <col className="w-11" />
                <col className="w-5" />
                <col />
                <col className="w-11" />
                <col className="w-5" />
                <col />
              </colgroup>
              <thead className="sr-only">
                <tr>
                  <th colSpan={3}>{t.oldSide}</th>
                  <th colSpan={3}>{t.newSide}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) =>
                  row.kind === "gap" ? (
                    <GapRow key={`gap-${index}`} colSpan={6} skipped={row.skipped} t={t} />
                  ) : (
                    <SplitPair key={row.right?.newLine != null ? `n${row.right.newLine}` : `o${row.left?.oldLine}-${index}`} left={row.left} right={row.right} context={context} />
                  ),
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-max border-collapse font-mono text-meta leading-5">
              <tbody>
                {file.lines.map((line, index) =>
                  line.kind === "GAP" ? <GapRow key={`gap-${index}`} colSpan={4} skipped={line.skipped ?? 0} t={t} /> : <UnifiedLine key={line.newLine != null && line.kind !== "DEL" ? `n${line.newLine}` : `d${index}`} line={line} context={context} />,
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

function GapRow({ colSpan, skipped, t }: { colSpan: number; skipped: number; t: ReviewStrings }) {
  return (
    <tr className="bg-muted/60 text-muted-foreground">
      <td colSpan={colSpan} className="px-3 py-1 font-sans text-meta">
        <span className="sticky left-3">⋯ {t.hiddenLines(skipped)}</span>
      </td>
    </tr>
  );
}

function targetOf(path: string, line: DiffLine | null): LineTarget | null {
  return line && line.newLine != null && line.kind !== "DEL" ? { file: path, line: line.newLine } : null;
}

function lineTone(line: DiffLine | null) {
  return line?.kind === "ADD" ? "bg-diff-add" : line?.kind === "DEL" ? "bg-diff-del" : "";
}

function Sign({ line }: { line: DiffLine | null }) {
  return (
    <td className={cn("select-none text-center align-top", line?.kind === "ADD" ? "text-diff-add-fg" : line?.kind === "DEL" ? "text-diff-del-fg" : "text-muted-foreground")} aria-hidden="true">
      {line?.kind === "ADD" ? "+" : line?.kind === "DEL" ? "−" : ""}
    </td>
  );
}

function Code({ line, context }: { line: DiffLine; context: RowContext }) {
  const lineTokens = context.tokenOf.get(line) ?? [{ text: line.text, className: "" }];
  return (
    <>
      {lineTokens.map((token, j) => (
        <span key={j} className={token.className}>
          {token.text}
        </span>
      ))}
      {line.text === "" && " "}
    </>
  );
}

// Số dòng bản mới: rê chuột hiện dấu + như GitHub (chỉ khi còn đang review).
function NewLineNumber({ target, isReadOnly }: { target: LineTarget | null; isReadOnly: boolean }) {
  return (
    <td className="relative select-none px-2 text-right align-top text-muted-foreground tabular-nums">
      {target?.line ?? ""}
      {target && !isReadOnly && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0.5 my-auto grid size-5 place-items-center rounded-md bg-primary text-primary-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
          <Plus className="size-3.5" />
        </span>
      )}
    </td>
  );
}

// Ô code của bản mới: là nút (bấm / Enter để nhận xét) khi còn đang review; sau khi chấm chỉ là chữ.
function CodeCell({ line, target, context, wrap, className }: { line: DiffLine; target: LineTarget | null; context: RowContext; wrap: boolean; className?: string }) {
  const { t, result, tabStop, selection, onLineClick, registerLine } = context;
  const key = target ? targetKey(target) : null;
  const isSelected = Boolean(target && selection && selection.file === target.file && target.line >= selection.from && target.line <= selection.to);
  const text = wrap ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre";
  return (
    <td className={cn("p-0 align-top", className)}>
      {target && key && result === null ? (
        <button
          type="button"
          ref={(element) => registerLine(key, element)}
          tabIndex={tabStop && targetKey(tabStop) === key ? 0 : -1}
          aria-label={t.lineLabel(target.line, line.text)}
          aria-pressed={isSelected}
          onClick={(event) => onLineClick(target, event.shiftKey)}
          className={cn("block w-full cursor-pointer px-3 text-left text-foreground outline-none group-hover:bg-diff-hover focus-visible:bg-diff-hover focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]", text)}
        >
          <Code line={line} context={context} />
        </button>
      ) : (
        <span className={cn("block px-3", text, line.kind === "DEL" ? "text-foreground/80" : "text-foreground")}>
          <Code line={line} context={context} />
        </span>
      )}
    </td>
  );
}

function rowState(target: LineTarget | null, context: RowContext) {
  const { marks, selection, flash, flagged, path } = context;
  const key = target ? targetKey(target) : null;
  return {
    isSelected: Boolean(target && selection && selection.file === path && target.line >= selection.from && target.line <= selection.to),
    hasMark: Boolean(target && isMarked(marks, path, target.line)),
    isFlagged: Boolean(target && flagged.has(target.line)),
    isFlash: Boolean(key && flash === key),
  };
}

function UnifiedLine({ line, context }: { line: DiffLine; context: RowContext }) {
  const target = targetOf(context.path, line);
  const { isSelected, hasMark, isFlagged, isFlash } = rowState(target, context);
  return (
    <>
      <tr
        id={target ? lineId(context.path, target.line) : undefined}
        className={cn("group scroll-mt-28 transition-colors duration-150 motion-reduce:transition-none", lineTone(line), isFlagged && "bg-diff-flag", isSelected && "bg-diff-selected", isFlash && "bg-diff-flash")}
      >
        <td className="w-10 select-none px-2 text-right align-top text-muted-foreground tabular-nums">{line.oldLine ?? ""}</td>
        <NewLineNumber target={target} isReadOnly={context.result !== null} />
        <Sign line={line} />
        <CodeCell line={line} target={target} context={context} wrap={false} className={cn((hasMark || isFlagged) && "shadow-[inset_2px_0_0_var(--primary)]")} />
      </tr>
      <ThreadRow target={target} colSpan={4} context={context} />
    </>
  );
}

function SplitPair({ left, right, context }: { left: DiffLine | null; right: DiffLine | null; context: RowContext }) {
  const target = targetOf(context.path, right);
  const { isSelected, hasMark, isFlagged, isFlash } = rowState(target, context);
  const rightTone = cn(lineTone(right?.kind === "CONTEXT" ? null : right), isFlagged && "bg-diff-flag", isSelected && "bg-diff-selected", isFlash && "bg-diff-flash");
  const leftTone = lineTone(left?.kind === "CONTEXT" ? null : left);
  const empty = "bg-muted/50";
  return (
    <>
      <tr id={target ? lineId(context.path, target.line) : undefined} className="group scroll-mt-28">
        <td className={cn("select-none px-2 text-right align-top text-muted-foreground tabular-nums", left ? leftTone : empty)}>{left?.oldLine ?? ""}</td>
        {left ? <Sign line={left.kind === "CONTEXT" ? null : left} /> : <td className={empty} />}
        {left ? <CodeCell line={left} target={null} context={context} wrap className={cn("border-r border-border", leftTone)} /> : <td className={cn("border-r border-border", empty)} />}
        {right ? <NewLineNumber target={target} isReadOnly={context.result !== null} /> : <td className={empty} />}
        {right ? <Sign line={right.kind === "CONTEXT" ? null : right} /> : <td className={empty} />}
        {right ? <CodeCell line={right} target={target} context={context} wrap className={cn(rightTone, (hasMark || isFlagged) && "shadow-[inset_2px_0_0_var(--primary)]")} /> : <td className={empty} />}
      </tr>
      <ThreadRow target={target} colSpan={6} context={context} />
    </>
  );
}

// Hàng nhận xét dưới một dòng: nhận xét của người học, ô soạn (desktop), và sau khi chấm, "Senior review" của lỗi kết thúc ở đây.
function ThreadRow({ target, colSpan, context }: { target: LineTarget | null; colSpan: number; context: RowContext }) {
  if (!target) return null;
  const { composer, selection, path, marks, result } = context;
  const mine = marksEndingAt(marks, path, target.line);
  const issues = issuesEndingAt(result, path, target.line);
  const showComposer = Boolean(composer && selection && selection.file === path && selection.to === target.line);
  if (!mine.length && !issues.length && !showComposer) return null;
  return (
    <tr>
      <td colSpan={colSpan} className="border-y border-border bg-background p-0 font-sans">
        <div className="sticky left-0 w-[var(--diff-viewport,100%)] max-w-full divide-y divide-border">
          {mine.map((mark) => (
            <MyComment key={mark.id} mark={mark} context={context} />
          ))}
          {showComposer && composer}
          {issues.map((issue) => (
            <SeniorComment key={issue.id} issue={issue} line={target.line} context={context} />
          ))}
        </div>
      </td>
    </tr>
  );
}

function MyComment({ mark, context }: { mark: Mark; context: RowContext }) {
  const { t, locale, marks, result, onEdit, onRemove, onOpenIssue } = context;
  const verdict = result?.marks.find((m) => m.index === marks.indexOf(mark))?.verdict;
  const alarm = falseAlarm(result, marks, mark);
  const counted = issueElsewhere(result, marks, mark);
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-3 py-2.5">
      <CategoryTag category={mark.category} t={t} />
      <div className="min-w-0 flex-1">
        <p className="text-meta text-muted-foreground">{t.lineRange(mark.from, mark.to)}</p>
        {mark.note.trim() && <p className="mt-0.5 text-desc whitespace-pre-wrap text-foreground">{mark.note}</p>}
        {alarm && (
          <div data-false-alarm={alarm.kind}>
            <RichText
              text={alarm.kind === "fine" ? alarm.why[locale] : alarm.kind === "near" ? t.falseAlarm.near(t.lineRange(alarm.from, alarm.to)) : t.falseAlarm.plain}
              size="desc"
              className="mt-1 max-w-[80ch]"
            />
          </div>
        )}
        {counted && (
          <button type="button" onClick={() => onOpenIssue(counted)} className="mt-1 inline-flex min-h-8 cursor-pointer items-center text-left text-desc font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {counted.title[locale]}
          </button>
        )}
      </div>
      {verdict ? (
        <VerdictLabel verdict={verdict} t={t} />
      ) : (
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => onEdit(mark)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
            <Pencil className="size-3.5" aria-hidden="true" />
            {t.edit}
          </button>
          <button type="button" onClick={() => onRemove(mark)} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none">
            <Trash2 className="size-3.5" aria-hidden="true" />
            {t.remove}
          </button>
        </div>
      )}
    </div>
  );
}

// Nhận xét mẫu của một lỗi đã cài, đặt ngay dưới dòng lỗi như một review comment: trạng thái (tìm thấy / bỏ sót), mức độ,
// loại, giải thích, bản sửa (mở khi cần) và câu phỏng vấn liên quan. Lỗi ở hai chỗ thì chỉ chỗ đầu mang id để nhảy tới.
function SeniorComment({ issue, line, context }: { issue: GradedIssue; line: number; context: RowContext }) {
  const { t, locale, path } = context;
  const first = issue.locations[0];
  const isPrimary = first.file === path && first.to === line;
  return (
    <article id={isPrimary ? inlineIssueId(issue.id) : undefined} className="scroll-mt-28 border-l-2 border-primary bg-primary-light/50 px-3 py-3 sm:px-4" aria-label={`${t.seniorTag}: ${issue.title[locale]}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-meta font-semibold text-foreground">{t.seniorTag}</span>
        <StatusLabel status={issue.status} t={t} />
        <SeverityLabel severity={issue.severity} t={t} />
        <CategoryTag category={issue.category} t={t} />
      </div>
      <h3 className="mt-2 text-ui font-semibold text-foreground">{issue.title[locale]}</h3>
      {issue.status === "PARTIAL" && issue.yourCategory && (
        <p className="mt-0.5 text-meta text-muted-foreground">
          {t.youTagged(t.categories[issue.yourCategory])}. {t.expected(issue.categories.map((c) => t.categories[c]).join(" / "))}
        </p>
      )}
      <RichText text={issue.explanation[locale]} size="desc" className="mt-2 max-w-[80ch]" />
      <details className="group/fix mt-3">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-meta font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 transition-transform group-open/fix:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
          {t.showFix}
        </summary>
        <div className="mt-2">
          <CodeWindow code={issue.fix} file={issue.fixFile} language={issue.fixFile.endsWith(".java") ? "java" : issue.fixFile.endsWith(".yml") || issue.fixFile.endsWith(".yaml") ? "yaml" : "text"} t={t} />
        </div>
      </details>
      {issue.related.length > 0 && (
        <ul className="mt-2">
          {issue.related.map((q) => (
            <li key={q.ref}>
              <Link href={localePath(locale, `/interview/${q.ref}/`)} className="inline-flex min-h-8 items-center py-1 text-meta font-medium text-foreground underline decoration-border-strong underline-offset-4 hover:text-primary hover:decoration-primary focus-visible:outline-2 focus-visible:outline-ring">
                {q.title[locale]}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
