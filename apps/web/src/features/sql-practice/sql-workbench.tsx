"use client";

import { Check, ChevronRight, CircleAlert, Clock, Eye, Lightbulb, LoaderCircle, Play, RotateCcw, Send, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import type { Diagnostic } from "@/features/coderun/api";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { markSolved, saveCode } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { addAttempt, ATTEMPTS_FOR_SOLUTION, getAttempts, progressKey } from "./attempts";
import { compareResults, type Cell, type ResultSet, type Verdict } from "./compare";
import { lineColumn, type SqlError, type SqlOutcome } from "./run-sql";
import { prepareDatabase, runQuery, TIMEOUT_MS } from "./runner";
import { sqlStrings } from "./strings";
import type { SqlCheck, SqlExerciseView, SqlSolution } from "./types";
import "@/features/coderun/coderun.css";

// Cùng editor CodeMirror với bài Java, chế độ SQL của PostgreSQL; tải lười cùng lang-sql sau khi khung đã hiện.
const CodeEditor = dynamic(() => import("./sql-editor").then((module) => module.SqlEditor), {
  ssr: false,
  loading: () => <div className="min-h-[18rem] bg-card" aria-hidden="true" />,
});

type CheckState = { kind: "loading" } | { kind: "ready"; check: SqlCheck } | { kind: "locked" } | { kind: "error" };
type RunState =
  | { kind: "idle" }
  | { kind: "busy"; mode: "run" | "submit"; loadingDb: boolean }
  | { kind: "done"; mode: "run" | "submit"; outcome: SqlOutcome; ms: number; sql: string; verdict: Verdict | null }
  | { kind: "timeout" }
  | { kind: "fatal"; message: string };

const MAX_SHOWN_ROWS = 200;
const MAX_DIFF_ROWS = 20;

// Trang luyện một bài SQL: đề (server dựng sẵn, truyền vào `task`), gợi ý, bảng dữ liệu, editor, Chạy / Nộp bài, kết quả.
// Chấm ngay trong trình duyệt: chạy SQL của người học trên PGlite rồi so với kết quả đúng tải từ /practice/sql/data/<slug>/.
export function SqlWorkbench({ locale, exercise, task, schema }: { locale: Locale; exercise: SqlExerciseView; task: ReactNode; schema: ReactNode }) {
  const text = sqlStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const key = progressKey(exercise.slug);
  const solved = Boolean(isHydrated && store.solved?.[key]);
  const saved = store.code?.[key]?.source;
  const editor = useRef<JavaEditorHandle>(null);
  const [source, setSource] = useState<string | null>(null);
  const [run, setRun] = useState<RunState>({ kind: "idle" });
  const [fetchedCheck, setCheck] = useState<CheckState>({ kind: "loading" });
  const [checkVersion, setCheckVersion] = useState(0);
  // Số lần nộp sai: đọc từ localStorage sau hydrate; đếm thêm trong phiên phòng khi không ghi được vào trình duyệt.
  const [sessionAttempts, setSessionAttempts] = useState(0);
  const [hintsShown, setHintsShown] = useState(0);
  const canGrade = exercise.access === "free" || isProUser(user);
  const check = useMemo<CheckState>(() => (!isUserLoading && !canGrade ? { kind: "locked" } : fetchedCheck), [isUserLoading, canGrade, fetchedCheck]);
  const attempts = Math.max(isHydrated ? getAttempts(exercise.slug) : 0, sessionAttempts);

  if (source === null && isHydrated) setSource(saved ?? exercise.starter);

  useEffect(() => {
    // Tải PostgreSQL ngay khi mở trang, để lần Chạy đầu không phải chờ.
    prepareDatabase().catch(() => undefined);
  }, []);

  // Kết quả đúng + gợi ý: chỉ hỏi khi được phép (bài pro cần Pro; proxy cũng chặn ở server).
  useEffect(() => {
    if (isUserLoading || !canGrade) return;
    let alive = true;
    fetch(localePath(locale, `/practice/sql/data/${exercise.slug}/`), { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!alive) return;
        if (response.status === 403) return setCheck({ kind: "locked" });
        if (!response.ok) return setCheck({ kind: "error" });
        setCheck({ kind: "ready", check: (await response.json()) as SqlCheck });
      })
      .catch(() => alive && setCheck({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, [canGrade, isUserLoading, exercise.slug, locale, checkVersion]);

  // Lưu nháp sau khi ngừng gõ (đồng bộ theo tài khoản như code Java).
  useEffect(() => {
    if (source === null) return;
    const timer = window.setTimeout(() => saveCode(key, source), 800);
    return () => window.clearTimeout(timer);
  }, [key, source]);

  const execute = useCallback(
    async (mode: "run" | "submit") => {
      if (source === null || run.kind === "busy") return;
      if (mode === "submit" && check.kind !== "ready") return;
      saveCode(key, source);
      setRun({ kind: "busy", mode, loadingDb: false });
      const slow = window.setTimeout(() => setRun((current) => (current.kind === "busy" ? { ...current, loadingDb: true } : current)), 400);
      const reply = await runQuery(source);
      window.clearTimeout(slow);
      if (reply.kind === "timeout") return setRun({ kind: "timeout" });
      if (reply.kind === "fatal") return setRun({ kind: "fatal", message: reply.message });
      let verdict: Verdict | null = null;
      if (mode === "submit" && check.kind === "ready" && reply.outcome.ok) verdict = compareResults(check.check.expected, reply.outcome.result, check.check.orderMatters);
      if (mode === "submit") {
        if (verdict?.ok) markSolved(key);
        else setSessionAttempts((value) => Math.max(value + 1, addAttempt(exercise.slug)));
      }
      setRun({ kind: "done", mode, outcome: reply.outcome, ms: reply.ms, sql: source, verdict });
    },
    [check, exercise.slug, key, run.kind, source],
  );

  const reset = () => {
    if (window.confirm(text.resetConfirm)) editor.current?.setValue(exercise.starter);
  };

  const diagnostics = useMemo<Diagnostic[]>(() => {
    if (run.kind !== "done" || run.outcome.ok || !run.outcome.error.position) return [];
    return [{ line: lineColumn(run.sql, run.outcome.error.position).line, severity: "error", message: run.outcome.error.message }];
  }, [run]);

  const busy = run.kind === "busy";
  const hints = check.kind === "ready" ? check.check.hints : [];
  const isSolutionOpen = solved || attempts >= ATTEMPTS_FOR_SOLUTION;

  return (
    // Điện thoại: đề → editor → kết quả → bảng dữ liệu. Từ lg: cột trái đề + bảng dữ liệu, cột phải editor (cao hai hàng).
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        {task}
        {solved && (
          <p className="mt-4 inline-flex items-center gap-1.5 text-ui font-semibold text-success">
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
            {text.solved}
          </p>
        )}
        {check.kind === "ready" && hints.length > 0 && (
          <section className="mt-6 border-t border-border pt-4" aria-labelledby="sql-hints">
            <h2 id="sql-hints" className="text-label text-muted-foreground">
              {text.hints}
            </h2>
            {hintsShown > 0 && (
              <ol className="mt-2 divide-y divide-border border-y border-border">
                {hints.slice(0, hintsShown).map((hint, index) => (
                  <li key={index} className="flex gap-2.5 py-2.5 text-desc text-foreground">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>
                      <span className="sr-only">{`${text.hint} ${index + 1}: `}</span>
                      <InlineMarkdown value={hint} />
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {hintsShown < hints.length && (
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setHintsShown((value) => value + 1)}>
                <Lightbulb />
                {text.showHint(hintsShown + 1, hints.length)}
              </Button>
            )}
          </section>
        )}
      </div>

      <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="border border-border bg-card">
          <div className="flex h-[2.375rem] items-center gap-3 border-b border-border bg-muted pr-1.5 pl-3.5">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-[#ff5f57]" />
              <span className="size-2.5 rounded-full bg-[#febc2e]" />
              <span className="size-2.5 rounded-full bg-[#28c840]" />
            </span>
            <span className="font-mono text-meta text-muted-foreground">query.sql</span>
            <span className="flex-1" />
            <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={busy || source === null}>
              <RotateCcw />
              {text.reset}
            </Button>
          </div>
          {source === null ? (
            <div className="min-h-[18rem]" aria-hidden="true" />
          ) : (
            <CodeEditor
              ref={editor}
              initialValue={source}
              onChange={setSource}
              onRun={() => void execute("run")}
              diagnostics={diagnostics}
              label={text.editorLabel(exercise.title)}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5">
            <span className="hidden text-meta text-muted-foreground sm:inline">{text.shortcut}</span>
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={() => void execute("run")} disabled={busy || source === null}>
                {busy && run.mode === "run" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Play />}
                {text.run}
              </Button>
              <Button type="button" onClick={() => void execute("submit")} disabled={busy || source === null || check.kind !== "ready"}>
                {busy && run.mode === "submit" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}
                {text.submit}
              </Button>
            </div>
          </div>
          <div aria-live="polite">
            {busy && (
              <div className="border-t border-border">
                <div className="coderun-progress h-0.5 overflow-hidden bg-muted" aria-hidden="true">
                  <span />
                </div>
                <p className="flex items-center gap-2 px-3 py-2.5 text-ui text-muted-foreground">
                  <Clock className="size-4" aria-hidden="true" />
                  {run.loadingDb ? text.loadingDb : text.running}
                </p>
              </div>
            )}
            {run.kind === "timeout" && <Notice tone="error">{text.timeout(TIMEOUT_MS / 1000)}</Notice>}
            {run.kind === "fatal" && <Notice tone="error">{text.dbFailed}</Notice>}
          </div>
        </div>

        {check.kind === "locked" && (
          <div className="mt-5">
            <ProLockPanel locale={locale} variant="sql" />
          </div>
        )}
        {check.kind === "error" && (
          <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 bg-destructive/10 px-4 py-3">
            <p className="text-desc text-destructive">{text.checkUnavailable}</p>
            <Button variant="outline" size="sm" onClick={() => (setCheck({ kind: "loading" }), setCheckVersion((value) => value + 1))}>
              <RotateCcw />
              {text.retry}
            </Button>
          </div>
        )}
        {check.kind === "loading" && !isUserLoading && canGrade && <Skeleton className="mt-5 h-10 w-full" />}

        {run.kind === "done" && <RunOutput locale={locale} run={run} expected={check.kind === "ready" ? check.check.expected : null} />}

        {check.kind === "ready" && (
          <SolutionBlock locale={locale} slug={exercise.slug} isOpen={isSolutionOpen} attempts={attempts} onUse={(value) => editor.current?.setValue(value)} />
        )}
      </div>

      <div className="min-w-0 lg:col-start-1 lg:-mt-8">{schema}</div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "error" | "info"; children: ReactNode }) {
  return <p role={tone === "error" ? "alert" : "status"} className={cn("border-t border-border px-3 py-2.5 text-ui", tone === "error" ? "bg-destructive/5 text-destructive" : "bg-warning-bg text-warning")}>{children}</p>;
}

function errorText(locale: Locale, error: SqlError) {
  const text = sqlStrings(locale);
  if (error.message === "empty") return text.emptySql;
  if (error.message === "no_result") return text.noResult;
  return error.message;
}

function RunOutput({ locale, run, expected }: { locale: Locale; run: Extract<RunState, { kind: "done" }>; expected: ResultSet | null }) {
  const text = sqlStrings(locale);
  const { outcome, verdict } = run;
  return (
    <section className="mt-5 border border-border bg-card" aria-labelledby="sql-output">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <h2 id="sql-output" className="text-label text-muted-foreground">
          {outcome.ok ? text.result : text.error}
        </h2>
        {outcome.ok && <p className="text-meta text-muted-foreground tabular-nums">{text.resultMeta(outcome.rowCount, run.ms)}</p>}
      </div>
      {run.mode === "submit" && outcome.ok && verdict && <VerdictPanel locale={locale} verdict={verdict} expected={expected} />}
      {!outcome.ok && (
        <div className="space-y-1.5 bg-destructive/5 px-3 py-3">
          <p className="flex items-start gap-2 text-ui text-destructive">
            <X className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden="true" />
            <span className="font-mono break-words">{errorText(locale, outcome.error)}</span>
          </p>
          {outcome.error.position && (
            <p className="pl-6 text-meta text-muted-foreground">
              {(({ line, column }) => text.position(line, column))(lineColumn(run.sql, outcome.error.position))}
            </p>
          )}
          {outcome.error.detail && <p className="pl-6 text-desc text-foreground">{`${text.detail}: ${outcome.error.detail}`}</p>}
          {outcome.error.hint && <p className="pl-6 text-desc text-foreground">{`${text.hint}: ${outcome.error.hint}`}</p>}
        </div>
      )}
      {outcome.ok && (
        <>
          {verdict && !verdict.ok && <p className="px-3 pt-3 pb-1.5 text-label text-muted-foreground">{text.yourResult}</p>}
          <ResultTable locale={locale} result={{ ...outcome.result, rows: outcome.result.rows.slice(0, MAX_SHOWN_ROWS) }} />
          {outcome.rowCount > MAX_SHOWN_ROWS && <p className="border-t border-border px-3 py-2 text-meta text-muted-foreground">{text.truncated(MAX_SHOWN_ROWS)}</p>}
        </>
      )}
    </section>
  );
}

function VerdictPanel({ locale, verdict, expected }: { locale: Locale; verdict: Verdict; expected: ResultSet | null }) {
  const text = sqlStrings(locale);
  if (verdict.ok)
    return (
      <p role="status" className="flex items-center gap-2 border-b border-border bg-success-bg px-3 py-3 text-ui font-semibold text-success">
        <Check className="size-4" strokeWidth={3} aria-hidden="true" />
        {text.passed}
      </p>
    );
  const columns = expected?.columns ?? [];
  return (
    <div role="status" className="border-b border-border">
      <p className="flex items-center gap-2 px-3 pt-3 text-ui font-semibold text-destructive">
        <CircleAlert className="size-4" aria-hidden="true" />
        {verdict.reason === "columns" ? text.columnsWrong : text.failed}
      </p>
      <p className="px-3 pt-1 pb-3 text-desc text-foreground">
        {verdict.reason === "columns" && text.columnsDetail(verdict.expected.join(", "), verdict.actual.join(", "))}
        {verdict.reason === "rows" && text.rowsWrong(verdict.missing.length, verdict.extra.length)}
        {verdict.reason === "order" && text.orderWrong(verdict.firstMismatch + 1)}
      </p>
      {verdict.reason === "rows" && (
        <div className={cn("grid gap-px border-t border-border bg-border", verdict.missing.length > 0 && verdict.extra.length > 0 && "xl:grid-cols-2")}>
          {verdict.missing.length > 0 && <DiffRows locale={locale} title={text.missingRows} columns={columns} rows={verdict.missing} tone="missing" />}
          {verdict.extra.length > 0 && <DiffRows locale={locale} title={text.extraRows} columns={columns} rows={verdict.extra} tone="extra" />}
        </div>
      )}
    </div>
  );
}

function DiffRows({ locale, title, columns, rows, tone }: { locale: Locale; title: string; columns: string[]; rows: Cell[][]; tone: "missing" | "extra" }) {
  const text = sqlStrings(locale);
  return (
    <div className="min-w-0 bg-card">
      <p className={cn("px-3 pt-2.5 pb-1.5 text-label", tone === "missing" ? "text-warning" : "text-destructive")}>{title}</p>
      <ResultTable locale={locale} result={{ columns, types: [], rows: rows.slice(0, MAX_DIFF_ROWS) }} compact />
      {rows.length > MAX_DIFF_ROWS && <p className="px-3 py-1.5 text-meta text-muted-foreground">{text.moreRows(rows.length - MAX_DIFF_ROWS)}</p>}
    </div>
  );
}

function ResultTable({ locale, result, compact }: { locale: Locale; result: ResultSet; compact?: boolean }) {
  const text = sqlStrings(locale);
  if (!result.rows.length && !compact) return <p className="px-3 py-3 text-ui text-muted-foreground">{text.noRows}</p>;
  return (
    <div className={cn("overflow-auto", compact ? "max-h-64" : "max-h-[26rem]")}>
      <table className="w-full border-collapse font-mono text-desc">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {result.columns.map((column, index) => (
              <th key={index} scope="col" className="border-b border-border px-3 py-1.5 text-left font-semibold whitespace-nowrap text-foreground">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-border last:border-b-0">
              {row.map((cell, index) => (
                <td key={index} className={cn("px-3 py-1 align-top whitespace-nowrap", cell === null ? "text-muted-foreground italic" : "text-foreground")}>
                  {cell === null ? text.nullValue : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type SolutionState = { kind: "closed" } | { kind: "loading" } | { kind: "ready"; solution: SqlSolution } | { kind: "error" };

function SolutionBlock({ locale, slug, isOpen, attempts, onUse }: { locale: Locale; slug: string; isOpen: boolean; attempts: number; onUse: (value: string) => void }) {
  const text = sqlStrings(locale);
  const [state, setState] = useState<SolutionState>({ kind: "closed" });
  const load = () => {
    setState({ kind: "loading" });
    fetch(localePath(locale, `/practice/sql/solution/${slug}/`), { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => setState(response.ok ? { kind: "ready", solution: (await response.json()) as SqlSolution } : { kind: "error" }))
      .catch(() => setState({ kind: "error" }));
  };
  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby="sql-solution">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sql-solution" className="text-label text-muted-foreground">
          {text.solution}
        </h2>
        {attempts > 0 && <p className="text-meta text-muted-foreground tabular-nums">{text.attempts(attempts)}</p>}
      </div>
      {!isOpen && <p className="mt-2 text-desc text-muted-foreground">{text.solutionLocked(ATTEMPTS_FOR_SOLUTION - attempts)}</p>}
      {isOpen && state.kind === "closed" && (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={load}>
          <Eye />
          {text.showSolution}
        </Button>
      )}
      {state.kind === "loading" && <p className="mt-2 text-desc text-muted-foreground">{text.loadSolution}</p>}
      {state.kind === "error" && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 bg-destructive/10 px-4 py-3">
          <p className="text-desc text-destructive">{text.checkUnavailable}</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RotateCcw />
            {text.retry}
          </Button>
        </div>
      )}
      {state.kind === "ready" && (
        <div className="mt-3">
          <div className="border border-border bg-card">
            <div className="flex h-9 items-center justify-between border-b border-border bg-muted pr-1.5 pl-3.5">
              <span className="font-mono text-meta text-muted-foreground">solution.sql</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => onUse(state.solution.solution)}>
                <ChevronRight />
                {text.copySolution}
              </Button>
            </div>
            <pre className="overflow-auto px-3.5 py-3 font-mono text-desc whitespace-pre text-foreground">{state.solution.solution}</pre>
          </div>
          <h3 className="mt-4 text-ui font-semibold text-foreground">{text.whyTitle}</h3>
          <p className="mt-1 text-desc text-foreground/85">
            <InlineMarkdown value={state.solution.explain} />
          </p>
        </div>
      )}
    </section>
  );
}

// `code` và **đậm** trong gợi ý / giải thích (cùng tập con như đề bài).
export function InlineMarkdown({ value }: { value: string }) {
  const parts = value.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 1 ? (
          <code key={index} className="bg-muted px-1 py-px font-mono text-[0.84em]">
            {part.slice(1, -1)}
          </code>
        ) : part.startsWith("**") && part.endsWith("**") ? (
          <strong key={index}>{part.slice(2, -2)}</strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}
