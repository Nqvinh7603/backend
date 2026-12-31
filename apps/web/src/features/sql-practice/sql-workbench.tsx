"use client";

import { Check, ChevronRight, Clock, Eye, Lightbulb, Plus, RotateCcw, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import type { Diagnostic } from "@/features/coderun/api";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { CaseChips, DataGrid, RunButtons, RunHistory, VerdictLine, WhyWrong } from "@/features/coderun/workspace/parts";
import { markResultRows } from "@/features/coderun/workspace/result-diff";
import { workspaceStrings } from "@/features/coderun/workspace/strings";
import { useRunHistory } from "@/features/coderun/workspace/use-run-history";
import { ExerciseWorkspace, type ConsoleTab, type WorkspaceNav } from "@/features/coderun/workspace/workspace";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { markSolved, saveCode } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { addAttempt, ATTEMPTS_FOR_SOLUTION, getAttempts, progressKey } from "./attempts";
import { compareResults, resultFingerprint, type Verdict } from "./compare";
import { diagnose } from "./diagnose";
import { lineColumn, withSetup, type SqlError, type SqlOutcome } from "./run-sql";
import { prepareDatabase, runQuery, TIMEOUT_MS } from "./runner";
import { SampleGrid } from "./sql-task";
import { sqlStrings } from "./strings";
import { whyDiagnosis, whySqlError } from "./why";
import type { SqlCheck, SqlExerciseView, SqlSample, SqlSolution, SqlTable } from "./types";
import type { SqlTables } from "@/features/coderun/completion/sql";
import "@/features/coderun/coderun.css";

// Cùng editor CodeMirror với bài Java, chế độ SQL của PostgreSQL; tải lười cùng lang-sql sau khi khung đã hiện.
const CodeEditor = dynamic(() => import("./sql-editor").then((module) => module.SqlEditor), {
  ssr: false,
  loading: () => <div className="h-full bg-card" aria-hidden="true" />,
});

type CheckState = { kind: "loading" } | { kind: "ready"; check: SqlCheck } | { kind: "locked" } | { kind: "error" };
type Done = {
  kind: "done";
  mode: "run" | "submit";
  outcome: SqlOutcome;
  ms: number;
  sql: string;
  offset: number;
  caseName: string;
  custom: boolean;
  verdict: Verdict | null;
};
type RunState = { kind: "idle" } | { kind: "busy"; mode: "run" | "submit"; loadingDb: boolean } | Done | { kind: "timeout" } | { kind: "fatal"; message: string };

const MAX_SHOWN_ROWS = 200;

// Màn làm một bài SQL: đề + bảng dữ liệu (server dựng sẵn) bên trái; editor, Test case (dữ liệu mẫu + case tự thêm) và
// Kết quả bên phải. Chấm ngay trong trình duyệt: chạy SQL trên PGlite rồi so với kết quả đúng tải từ /practice/sql/data/<slug>/.
export function SqlWorkbench({
  locale,
  exercise,
  nav,
  task,
  schema,
  inputTables,
  suggestTables,
}: {
  locale: Locale;
  exercise: SqlExerciseView;
  nav: WorkspaceNav;
  task: ReactNode;
  schema: ReactNode;
  inputTables: { table: SqlTable; sample: SqlSample }[];
  /** Tên bảng và cột cho gợi ý khi gõ. */
  suggestTables: SqlTables;
}) {
  const text = sqlStrings(locale);
  const ws = workspaceStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const key = progressKey(exercise.slug);
  const solved = Boolean(isHydrated && store.solved?.[key]);
  const saved = store.code?.[key]?.source;
  const editor = useRef<JavaEditorHandle>(null);
  const history = useRunHistory(key);
  const [source, setSource] = useState<string | null>(null);
  const [run, setRun] = useState<RunState>({ kind: "idle" });
  const [fetchedCheck, setCheck] = useState<CheckState>({ kind: "loading" });
  const [checkVersion, setCheckVersion] = useState(0);
  const [sessionAttempts, setSessionAttempts] = useState(0);
  const [hintsShown, setHintsShown] = useState(0);
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("tests");
  const [cases, setCases] = useState<string[]>([]);
  const [activeCase, setActiveCase] = useState(0);
  const [version, setVersion] = useState(0);
  // Bài pro: thử lấy dữ liệu chấm (proxy trừ một lượt thử chạy code Pro, hết lượt thì 403); bài pro_only: chỉ Pro.
  const canGrade = exercise.access !== "pro_only" || isProUser(user);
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
    fetch(localePath(locale, `/practice/sql/data/${exercise.slug}/`), {
      credentials: "same-origin",
      cache: "no-store",
    })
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

  const busy = run.kind === "busy";
  const canSubmit = check.kind === "ready";

  const execute = async (mode: "run" | "submit") => {
    if (source === null || run.kind === "busy") return;
    if (mode === "submit" && check.kind !== "ready") return;
    saveCode(key, source);
    setConsoleTab("result");
    setVersion((value) => value + 1);
    setRun({ kind: "busy", mode, loadingDb: false });
    // Nộp bài luôn chấm trên dữ liệu mẫu; Chạy dùng case đang chọn (0 = dữ liệu mẫu).
    const custom = mode === "run" && activeCase > 0;
    const { sql, offset } = custom ? withSetup(cases[activeCase - 1] ?? "", source) : { sql: source, offset: 0 };
    const caseName = custom ? text.customCase(activeCase + 1) : text.baseCase;
    const slow = window.setTimeout(() => setRun((current) => (current.kind === "busy" ? { ...current, loadingDb: true } : current)), 400);
    const reply = await runQuery(sql);
    window.clearTimeout(slow);
    const kind = mode;
    if (reply.kind === "timeout") {
      history.add({
        mode: kind,
        status: "error",
        note: text.timeout(TIMEOUT_MS / 1000),
      });
      return setRun({ kind: "timeout" });
    }
    if (reply.kind === "fatal") {
      history.add({ mode: kind, status: "error", note: text.dbFailed });
      return setRun({ kind: "fatal", message: reply.message });
    }
    let verdict: Verdict | null = null;
    if (mode === "submit" && check.kind === "ready" && reply.outcome.ok) verdict = compareResults(check.check.expected, reply.outcome.result, check.check.orderMatters);
    if (mode === "submit") {
      if (verdict?.ok) markSolved(key);
      else setSessionAttempts((value) => Math.max(value + 1, addAttempt(exercise.slug)));
    }
    const outcome = reply.outcome;
    history.add({
      mode: kind,
      status: !outcome.ok ? "error" : mode === "submit" ? (verdict?.ok ? "accepted" : "failed") : "passed",
      ms: reply.ms,
      note: !outcome.ok ? errorText(locale, outcome.error) : mode === "run" ? `${caseName}: ${text.resultMeta(outcome.rowCount, reply.ms)}` : undefined,
    });
    setRun({
      kind: "done",
      mode,
      outcome,
      ms: reply.ms,
      sql,
      offset,
      caseName,
      custom,
      verdict,
    });
  };

  const reset = () => {
    if (window.confirm(text.resetConfirm)) editor.current?.setValue(exercise.starter);
  };

  const diagnostics = useMemo<Diagnostic[]>(() => {
    if (run.kind !== "done" || run.outcome.ok || !run.outcome.error.position) return [];
    const position = run.outcome.error.position - run.offset;
    if (position < 1) return [];
    return [
      {
        line: lineColumn(run.sql.slice(run.offset), position).line,
        severity: "error",
        message: run.outcome.error.message,
      },
    ];
  }, [run]);

  const hints = check.kind === "ready" ? check.check.hints : [];
  const isSolutionOpen = solved || attempts >= ATTEMPTS_FOR_SOLUTION;
  const mark = run.kind === "done" ? (!run.outcome.ok || (run.verdict && !run.verdict.ok) ? "fail" : run.verdict?.ok ? "pass" : null) : run.kind === "timeout" || run.kind === "fatal" ? "fail" : null;

  const helpPane = (
    <>
      {check.kind === "locked" && <ProLockPanel locale={locale} variant="sql" proOnly={exercise.access === "pro_only"} />}
      {check.kind === "loading" && !isUserLoading && canGrade && <Skeleton className="h-10 w-full" />}
      {check.kind === "error" && <CheckError locale={locale} onRetry={() => (setCheck({ kind: "loading" }), setCheckVersion((value) => value + 1))} />}
      {check.kind === "ready" && hints.length > 0 && (
        <section aria-labelledby="sql-hints">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="sql-hints" className="text-subhead text-foreground">
              {text.hints}
            </h2>
            <span className="text-meta text-muted-foreground tabular-nums">{`${hintsShown}/${hints.length}`}</span>
          </div>
          {hintsShown > 0 && (
            <ol className="mt-3 divide-y divide-border border-y border-border">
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
      {check.kind === "ready" && <SolutionBlock locale={locale} slug={exercise.slug} isOpen={isSolutionOpen} attempts={attempts} onUse={(value) => editor.current?.setValue(value)} />}
    </>
  );

  const testsPane = (
    <div className="space-y-4 p-4">
      <CaseChips
        count={cases.length + 1}
        active={activeCase}
        onSelect={setActiveCase}
        label={(index) => (index === 0 ? text.baseCase : text.customCase(index + 1))}
        extra={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setCases((list) => [...list, text.caseSetupTemplate]);
              setActiveCase(cases.length + 1);
            }}
          >
            <Plus />
            {ws.addCase}
          </Button>
        }
      />
      {activeCase === 0 ? (
        <>
          <p className="text-desc text-muted-foreground">{text.baseCaseNote}</p>
          {inputTables.map(({ table, sample }) => (
            <div key={table.name}>
              <p className="font-mono text-ui font-semibold text-foreground">{table.name}</p>
              <div className="mt-1">
                <SampleGrid locale={locale} table={table} sample={sample} />
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="sql-case-setup" className="text-label text-muted-foreground">
              {text.caseSetupLabel}
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setCases((list) => list.filter((_, index) => index !== activeCase - 1));
                setActiveCase(0);
              }}
            >
              <X />
              {ws.removeCase(activeCase + 1)}
            </Button>
          </div>
          <textarea
            id="sql-case-setup"
            value={cases[activeCase - 1] ?? ""}
            onChange={(event) => setCases((list) => list.map((value, index) => (index === activeCase - 1 ? event.target.value : value)))}
            spellCheck={false}
            rows={7}
            className="w-full resize-y rounded-lg border border-border bg-card px-3 py-2 font-mono text-desc text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <p className="text-desc text-muted-foreground">{text.customCaseNote}</p>
        </>
      )}
    </div>
  );

  const resultPane = (
    <div className="space-y-4 p-4">
      {check.kind === "locked" && <ProLockPanel locale={locale} variant="sql" proOnly={exercise.access === "pro_only"} />}
      {run.kind === "idle" && <p className="text-ui text-muted-foreground">{ws.noRunYet}</p>}
      {run.kind === "busy" && (
        <div>
          <div className="coderun-progress h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span />
          </div>
          <p className="mt-2 flex items-center gap-2 text-ui text-muted-foreground">
            <Clock className="size-4" aria-hidden="true" />
            {run.loadingDb ? text.loadingDb : text.running}
          </p>
        </div>
      )}
      {run.kind === "timeout" && <Notice>{text.timeout(TIMEOUT_MS / 1000)}</Notice>}
      {run.kind === "fatal" && <Notice>{text.dbFailed}</Notice>}
      {run.kind === "done" && <RunOutput key={version} locale={locale} run={run} check={check.kind === "ready" ? check.check : null} orderMatters={exercise.orderMatters} />}
    </div>
  );

  return (
    <ExerciseWorkspace
      locale={locale}
      nav={nav}
      panes={{
        statement: (
          <>
            {task}
            {solved && <SolvedNote label={text.solved} />}
            {schema}
          </>
        ),
        help: helpPane,
        submissions: <RunHistory locale={locale} runs={history.runs} summary={attempts > 0 ? <p className="text-desc text-muted-foreground tabular-nums">{text.attempts(attempts)}</p> : undefined} />,
      }}
      submissionsCount={history.runs.length}
      editorBar={
        <>
          <span className="font-mono text-meta text-muted-foreground">query.sql</span>
          {solved && <SolvedNote label={text.solved} compact />}
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={busy || source === null}>
            <RotateCcw />
            {text.reset}
          </Button>
        </>
      }
      editor={
        source === null ? (
          <div className="h-full bg-card" aria-hidden="true" />
        ) : (
          <CodeEditor ref={editor} fill initialValue={source} onChange={setSource} onRun={() => void execute("run")} diagnostics={diagnostics} label={text.editorLabel(exercise.title)} tables={suggestTables} />
        )
      }
      consoleTab={consoleTab}
      onConsoleTab={setConsoleTab}
      resultMark={mark}
      tests={testsPane}
      result={resultPane}
      footerStatus={busy ? <span>{run.loadingDb ? text.loadingDb : text.running}</span> : activeCase > 0 ? <span>{text.customCase(activeCase + 1)}</span> : undefined}
      actions={
        <RunButtons
          locale={locale}
          busy={busy ? (run.mode === "run" ? "RUN" : "SUBMIT") : null}
          disabled={busy || source === null}
          onRun={() => void execute("run")}
          onSubmit={() => void execute("submit")}
          submitDisabled={!canSubmit}
        />
      }
      onRun={() => void execute("run")}
      onSubmit={() => void execute("submit")}
      resultVersion={version}
    />
  );
}

function SolvedNote({ label, compact }: { label: string; compact?: boolean }) {
  return (
    <p className={cn("inline-flex items-center gap-1 font-semibold text-success", compact ? "text-meta" : "mt-4 text-ui")}>
      <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
      {label}
    </p>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="bg-destructive/5 px-3 py-2.5 text-ui text-destructive">
      {children}
    </p>
  );
}

function CheckError({ locale, onRetry }: { locale: Locale; onRetry: () => void }) {
  const text = sqlStrings(locale);
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3">
      <p className="text-desc text-destructive">{text.checkUnavailable}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCcw />
        {text.retry}
      </Button>
    </div>
  );
}

function errorText(locale: Locale, error: SqlError) {
  const text = sqlStrings(locale);
  if (error.message === "empty") return text.emptySql;
  if (error.message === "no_result") return text.noResult;
  return error.message;
}

function RunOutput({ locale, run, check, orderMatters }: { locale: Locale; run: Done; check: SqlCheck | null; orderMatters: boolean }) {
  const text = sqlStrings(locale);
  const { outcome, verdict } = run;
  const expected = check?.expected;
  if (!outcome.ok) {
    const inSetup = outcome.error.position !== undefined && outcome.error.position <= run.offset;
    const where = outcome.error.position && !inSetup ? lineColumn(run.sql.slice(run.offset), outcome.error.position - run.offset) : null;
    const why = whySqlError(locale, outcome.error.code);
    return (
      <div className="space-y-1.5">
        <VerdictLine tone="fail" title={inSetup ? text.setupError : text.error} />
        <p className="rounded-lg bg-destructive/5 px-3 py-2 font-mono text-ui break-words text-destructive">{errorText(locale, outcome.error)}</p>
        {where && <p className="text-meta text-muted-foreground">{text.position(where.line, where.column)}</p>}
        {outcome.error.detail && <p className="text-desc text-foreground">{`${text.detail}: ${outcome.error.detail}`}</p>}
        {outcome.error.hint && <p className="text-desc text-foreground">{`${text.hint}: ${outcome.error.hint}`}</p>}
        {why && <WhyWrong title={text.whyWrong} why={why} />}
      </div>
    );
  }
  const shown = {
    ...outcome.result,
    rows: outcome.result.rows.slice(0, MAX_SHOWN_ROWS),
  };
  const meta = text.resultMeta(outcome.rowCount, run.ms);
  const orderNote = orderMatters ? text.orderMatters : text.orderFree;
  if (run.mode === "run" || !verdict || !check || !expected)
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-ui font-semibold text-foreground">{text.caseResult(run.caseName)}</p>
          <p className="text-meta text-muted-foreground tabular-nums">{meta}</p>
        </div>
        <DataGrid grid={shown} nullLabel={text.nullValue} emptyLabel={text.noRows} maxHeight="max-h-[28rem]" />
        {outcome.rowCount > MAX_SHOWN_ROWS && <p className="text-meta text-muted-foreground">{text.truncated(MAX_SHOWN_ROWS)}</p>}
        {!run.custom && <p className="text-meta text-muted-foreground">{text.runTip}</p>}
      </div>
    );
  if (verdict.ok)
    return (
      <div className="space-y-3">
        <VerdictLine tone="pass" title={text.passed} detail={meta} />
        <DataGrid grid={shown} nullLabel={text.nullValue} emptyLabel={text.noRows} maxHeight="max-h-[28rem]" />
      </div>
    );
  const marks = markResultRows(expected, outcome.result, orderMatters);
  // Trúng kết quả của một câu sai hay gặp thì nói đúng lý do của câu đó; không thì đọc từ phần lệch.
  const fingerprint = resultFingerprint(expected, outcome.result, check.orderMatters);
  const why = check.mistakes?.find((mistake) => mistake.fingerprint === fingerprint)?.why ?? whyDiagnosis(locale, diagnose(expected, outcome.result, verdict));
  const detail =
    verdict.reason === "columns"
      ? text.columnsDetail(verdict.expected.join(", "), verdict.actual.join(", "))
      : verdict.reason === "rows"
        ? text.rowsWrong(verdict.missing.length, verdict.extra.length)
        : text.orderWrong(verdict.firstMismatch + 1);
  return (
    <div className="space-y-4">
      <div>
        <VerdictLine tone="fail" title={verdict.reason === "columns" ? text.columnsWrong : text.failed} detail={meta} />
        <p className="mt-1 text-desc text-foreground">{detail}</p>
        <p className="mt-1 text-meta text-muted-foreground">{orderNote}</p>
      </div>
      <WhyWrong title={text.whyWrong} why={why} />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-label text-muted-foreground">{text.yourResult}</p>
          <DataGrid grid={shown} marks={marks.actual} nullLabel={text.nullValue} emptyLabel={text.noRows} />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-label text-muted-foreground">{text.expectedResult}</p>
          <DataGrid grid={expected} marks={marks.expected} tone="warning" nullLabel={text.nullValue} emptyLabel={text.noRows} />
        </div>
      </div>
    </div>
  );
}

type SolutionState = { kind: "closed" } | { kind: "loading" } | { kind: "ready"; solution: SqlSolution } | { kind: "error" };

function SolutionBlock({ locale, slug, isOpen, attempts, onUse }: { locale: Locale; slug: string; isOpen: boolean; attempts: number; onUse: (value: string) => void }) {
  const text = sqlStrings(locale);
  const [state, setState] = useState<SolutionState>({ kind: "closed" });
  const load = () => {
    setState({ kind: "loading" });
    fetch(localePath(locale, `/practice/sql/solution/${slug}/`), {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) =>
        setState(
          response.ok
            ? {
                kind: "ready",
                solution: (await response.json()) as SqlSolution,
              }
            : { kind: "error" },
        ),
      )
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
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3">
          <p className="text-desc text-destructive">{text.checkUnavailable}</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RotateCcw />
            {text.retry}
          </Button>
        </div>
      )}
      {state.kind === "ready" && (
        <div className="mt-3">
          <div className="overflow-clip rounded-2xl border border-border bg-card">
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
          <code key={index} className="rounded-sm bg-muted px-1 py-px font-mono text-[0.84em]">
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
